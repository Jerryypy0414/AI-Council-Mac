"""Loopback contract server for checking the installed app without personal accounts.
Run explicitly in the disposable Check build only. No third-party network calls.
"""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import json,os,sys
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def send(self,body,code=200):
        payload=json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type","application/json")
        self.send_header("Content-Length",str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)
    def authorized(self):
        if self.headers.get('Authorization') != 'Bearer local-council-check':
            self.send({"error":"Unauthorized"},401)
            print("DENIED", self.command, flush=True)
            return False
        return True
    def probe(self):
        # Check the full HTTP exchange, including which credentials actually
        # reached the server. Each wire uses an isolated path and shape.
        wire, _, path = self.path[len("/v1/probe/wire-"):].partition("/")
        expected = {
            "chat": {"authorization": "Bearer local-council-check"},
            "responses": {"authorization": "Bearer local-council-check"},
            "gemini": {"x-goog-api-key": "local-council-check"},
            "anthropic": {"x-api-key": "local-council-check"},
            "ollama": {}
        }
        auth = {h: self.headers[h] for h in ("authorization", "x-goog-api-key", "x-api-key", "api-key") if h in self.headers}
        if auth != expected.get(wire):
            return self.send({"error": "credentials"}, 401)
        if self.command == "GET":
            if path != ("tags" if wire == "ollama" else "models"):
                return self.send({"error": "catalog path"}, 404)
            if wire == "gemini":
                return self.send({"models": [
                    {"name": "models/probe-model", "supportedGenerationMethods": ["generateContent"]},
                    {"name": "models/probe-embedding", "supportedGenerationMethods": ["embedContent"]}
                ]})
            if wire == "ollama":
                return self.send({"models": [{"name": "probe-model"}]})
            return self.send({"data": [{"id": "probe-model"}]})
        data = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
        if wire != "gemini" and data.get("model") != "probe-model":
            return self.send({"error": "model"}, 400)
        if wire == "gemini" and path == "models/probe-model:generateContent" and data.get("contents"):
            return self.send({"candidates": [{"content": {"parts": [{"text": "OK"}]}}]})
        if wire == "responses" and path == "responses" and data.get("input") and data.get("store") is False:
            return self.send({"output": [{"type": "message", "content": [{"type": "output_text", "text": "OK"}]}]})
        if data.get("messages"):
            if wire == "anthropic" and path == "messages" and self.headers.get("anthropic-version"):
                return self.send({"content": [{"type": "text", "text": "OK"}]})
            if wire == "chat" and path == "chat/completions":
                return self.send({"choices": [{"message": {"content": "OK"}}]})
            if wire == "ollama" and path == "chat" and data.get("stream") is False:
                return self.send({"message": {"content": "OK"}})
        return self.send({"error": "incorrect wire format"}, 400)
    def do_GET(self):
        if self.path.startswith("/v1/probe/"): return self.probe()
        if not self.authorized(): return
        if self.path!='/v1/models':return self.send({"error":"path"},404)
        print("GET models, key accepted",flush=True)
        self.send({"data":[{"id":"contract-a"},{"id":"contract-b","supported_reasoning_efforts":["low","high","not-real"]}]})
    def do_POST(self):
        if self.path.startswith("/v1/probe/"): return self.probe()
        if not self.authorized():return
        if self.path!='/v1/chat/completions':return self.send({"error":"path"},404)
        data=json.loads(self.rfile.read(int(self.headers.get("Content-Length","0"))))
        if data.get('model')=='forbidden-model':
            return self.send({"error":{"code":"Model.AccessDenied","message":"fixture-private-token"}},403)
        if data.get('model')=='forbidden-budget':
            return self.send({"code":"Arrearage","message":"fixture-private-token"},403)
        if data.get('model')=='forbidden-quota':
            return self.send({"error":{"type":"AllocationQuota.FreeTierOnly","message":"fixture-private-token"}},403)
        if data.get('model')=='forbidden-other':
            return self.send({"error":{"code":"fixture-private-token","message":"fixture-private-token"}},403)
        if data.get("model") not in ("contract-a","contract-b"):return self.send({"error":"model"},400)
        if "reasoning_effort" in data and (data["model"]!="contract-b" or data["reasoning_effort"] not in {"low","high"}):return self.send({"error":"effort"},400)
        prompt=data["messages"][-1]["content"]
        if data.get("stream"):
            if (data["model"]!="contract-b" or self.headers.get("X-Org")!="private-placeholder"
                    or "baseURL" in data or "user" in data or self.headers.get("Accept")!="text/event-stream"):
                return self.send({"error":"wrong route or headers"},400)
            event={"model":"contract-b-served","choices":[{"delta":{"content":"LINK_OK"}}]}
            payload=("data: "+json.dumps(event)+"\n\ndata: [DONE]\n\n").encode()
            self.send_response(200)
            self.send_header("Content-Type","text/event-stream")
            self.send_header("Content-Length",str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        if "effort check" in prompt.lower() and data.get("reasoning_effort")!="high":return self.send({"error":"missing effort"},400)
        if 'Connection' in prompt:
            kind,answer='check','OK'
        elif 'Assign a team' in prompt:
            kind,answer='assignment',json.dumps({"chair":1,"reason":"One selected participant will summarize the proposal."})
        elif 'in a free discussion' in prompt:
            model=data["model"]
            if 'assignment is Discussion' in prompt and 'Round 1 of' in prompt:
                if 'Conversation (quoted JSON)' in prompt:return self.send({"error":"opening leaked history"},400)
                kind,answer='opening',model+' initial view'
            elif 'assignment is Discussion' in prompt and 'Round 2 of' in prompt:
                if not all(m+' initial view' in prompt for m in ('contract-a','contract-b')):
                    return self.send({"error":"missing opening"},400)
                kind,answer='discussion',model+' considered both views.\n[[READY]]'
            elif 'assignment is Decision' in prompt:
                if model!='contract-a' or not all(m+' considered both views.' in prompt for m in ('contract-a','contract-b')):
                    return self.send({"error":"wrong summarizer or missing exchange"},400)
                kind,answer='summary','Both local participants contributed to the final conclusion.'
            else:return self.send({"error":"unexpected free discussion step"},400)
        elif 'assignment is Decision' in prompt:
            kind,answer='decision','## Verified\n\nOnly the selected provider received a proposal and a decision request.'
        elif 'assignment is Proposal' in prompt:
            kind,answer='proposal','Run a local contract check and verify the decision appears in the notes.'
        else:kind,answer='other','Unexpected step'
        print("POST",data["model"],kind,"key accepted",flush=True)
        self.send({"choices":[{"message":{"role":"assistant","content":answer}}],"usage":{"prompt_tokens":10,"completion_tokens":3}})
if __name__=='__main__':
    with ThreadingHTTPServer(("127.0.0.1",0),Handler) as server:
        print("http://127.0.0.1:"+str(server.server_port)+"/v1",os.getpid(),flush=True)
        server.serve_forever()
