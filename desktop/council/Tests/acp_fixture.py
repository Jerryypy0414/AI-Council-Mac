"""Offline ACP peer for the Swift bridge contract. Never opens a network connection."""
import json
import os
import sys


def send(**message):
    print(json.dumps({"jsonrpc": "2.0", **message}), flush=True)


def receive():
    return json.loads(input())


def reply(message, result):
    send(id=message["id"], result=result)


def reverse(number, method, **params):
    send(id=number, method=method, params={"sessionId": session, **params})
    result = receive()
    assert result["id"] == number
    return result


def update(kind, text):
    send(method="session/update", params={"sessionId": session,
        "update": {"sessionUpdate": kind, "content": {"type": "text", "text": text}}})


def config():
    return [{"id": "engine", "type": "select", "category": "model", "currentValue": model,
             "options": [{"group": "local", "options": [{"value": value, "name": value} for value in available]}]},
            {"id": "mode", "type": "select", "currentValue": mode, "options": [{"value": "plan"}, {"value": "build"}]},
            {"id": "reasoning_effort", "type": "select", "currentValue": effort,
             "options": [{"value": "low"}, {"value": "high"}]}]


variant = sys.argv[1]
session = "acp-test-session"
available = ["test/default", "next(openai)"]
model, mode, effort = available[0], "build", "low"
hello = receive()
assert hello["method"] == "initialize"
editable = hello["params"]["clientCapabilities"]["fs"]["writeTextFile"]
assert not hello["params"]["clientCapabilities"]["terminal"]
reply(hello, {"protocolVersion": 1})
new = receive()
assert new["method"] == "session/new" and new["params"]["mcpServers"] == []
assert os.path.samefile(new["params"]["cwd"], os.getcwd())
if variant == "login":
    send(id=new["id"], error={"code": -32000, "message": "fixture-private-token"})
    sys.exit(0)
if variant == "legacy":
    reply(new, {"sessionId": session, "models": {"currentModelId": model,
                "availableModels": [{"modelId": value} for value in available]}})
else:
    reply(new, {"sessionId": session, "configOptions": config()})
for line in sys.stdin:
    call = json.loads(line)
    method, params = call["method"], call["params"]
    assert params["sessionId"] == session
    if method == "session/set_config_option":
        key = params["configId"]
        if key == "engine":
            if variant != "refuse":
                model = params["value"]
        elif key == "mode":
            mode = params["value"]
        elif key == "reasoning_effort":
            effort = params["value"]
        reply(call, {"configOptions": config()})
    elif method == "session/set_model":
        model = params["modelId"]
        reply(call, {})
    else:
        assert method == "session/prompt" and params["prompt"][0]["text"] == "test"
        assert editable or mode == "plan" or variant == "legacy"
        assert model in available
        update("agent_thought_chunk", "hidden")
        permission = [{"optionId": x, "name": x, "kind": x} for x in ("allow_always", "allow_once", "reject_once")]
        file = os.path.join(os.getcwd(), "notes", "sample.txt")
        for kind, path, ok in (("edit", file, editable), ("execute", file, False),
                               ("edit", "../outside.txt", False), ("edit", ".git/config", False)):
            choice = reverse(42, "session/request_permission", options=permission,
                             toolCall={"kind": kind, "locations": [{"path": path}]})
            assert choice["result"]["outcome"]["optionId"] == ("allow_once" if ok else "reject_once"), (kind,path,ok,choice)
        assert "error" in reverse(43, "terminal/create", command="echo")
        result = reverse(44, "fs/write_text_file", path=file, content="first\nsecond")
        if editable:
            assert result["result"] == {}
            assert reverse(45, "fs/read_text_file", path=file, line=2)["result"]["content"] == "second"
        else:
            assert "error" in result and not os.path.exists(file)
        update("agent_message_chunk", "fixture ")
        update("agent_message_chunk", model)
        reply(call, {"stopReason": "cancelled" if variant == "partial" else "end_turn",
                     "usage": {"inputTokens": 9, "outputTokens": 3}})
        break
