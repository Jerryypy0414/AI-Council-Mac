#version 300 es
precision highp float;
uniform float clockTime;
uniform vec2 resolution;
uniform sampler2D field;
out vec4 pixel;

mat2 roll(float a) {
  float s=sin(a),c=cos(a);
  return mat2(c,-s,s,c);
}
float noise2(vec2 p) {
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return texture(field,(i+f+.5)/256.).r;
}
float noise3(vec3 p) {
  vec3 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  vec2 uv=i.xy+f.xy+vec2(37.,17.)*i.z;
  return mix(texture(field,(uv+.5)/256.).r,texture(field,(uv+vec2(37.,17.)+.5)/256.).r,f.z);
}
float distanceField(vec2 p) {
  float n=0.,a=.52;
  for(int i=0;i<5;i++){
    n+=a*noise2(p);
    p=mat2(1.68,-1.12,1.12,1.68)*p+vec2(8.9,17.2);
    a*=.5;
  }
  return n;
}
float terrain(vec3 p) {
  float n=0.,a=.53;
  for(int i=0;i<5;i++) {
    n+=a*noise3(p);
    p=p.yzx*2.07+vec3(11.,1.,7.);
    a*=.5;
  }
  return n;
}
vec3 galaxy(vec2 p,float time) {
  vec2 q=roll(.25)*p/162.+vec2(.026*time,-.025*time);
  float haze=distanceField(q*1.85);
  float cloud=distanceField(q*3.14+haze*2.);
  float lane=abs(q.y*.58+.014*time+.66*sin(q.x*.97-time*.025)+.5*haze-.37);
  float smoke=exp(-2.8*lane)*smoothstep(.16,.79,cloud);
  vec3 gas=mix(vec3(.035,.38,.89),vec3(.74,.14,.6),smoothstep(.36,.7,haze));
  return vec3(.012,.023,.084)+.078*gas+.88*gas*smoke+vec3(.37,.31,.26)*pow(smoke,2.);
}
// Project stars into depth slices. Elongate their trails radially as the ship accelerates.
vec3 stars(vec2 p,float travel,float warp) {
  vec3 light=vec3(0.);
  float angle=atan(p.y,p.x)/6.2831853+.5;
  float d=max(length(p),.05);
  for(int i=0;i<4;i++) {
    float fi=float(i);
    float rays=156.+fi*56.;
    vec2 uv=vec2(angle*rays+fi*16.,log2(d)*1.25-travel*(.76+fi*.19)+fi*5.);
    vec2 id=floor(uv);
    vec3 r=texture(field,(id+fi*29.+.5)/256.).rgb;
    vec2 offset=fract(uv)-(.16+r.xy*.68);
    // The polar grid keeps each trail aligned with its vanishing point.
    float transverse=abs(offset.x)*6.2831853*d/rays;
    float halfWidth=.26+r.z*r.z*.66;
    float lengthPx=abs(offset.y)*d*.55451;
    float trail=min(d*.084,halfWidth+d*(.002+.082*warp)*(.32+r.z));
    float signedDist=length(vec2(transverse,max(0.,lengthPx-trail)));
    float point=1.-smoothstep(0.,halfWidth+.42,signedDist);
    float hot=pow(r.z,5.)*.46*exp(-signedDist*.61);
    float bright=(point+hot)*smoothstep(.16,.54,r.z)*smoothstep(8.,73.,d);
    light+=mix(vec3(.38,.7,1.),vec3(1.,.9,.77),r.y)*bright;
  }
  return light;
}
vec3 planet(vec3 back,vec2 screen,vec2 center,float radius,float t,bool rings,float opacity) {
  vec2 uv=roll(rings?.22:-.32)*(screen-center)/radius;
  float d=length(uv);
  vec3 sun=normalize(vec3(rings?-.81:.8,.53,.16));
  vec3 air=rings?vec3(1.,.53,.24):vec3(.14,.62,1.);
  vec3 result=back;
  float halo=exp(-max(0.,d-1.)*14.)*.29+exp(-max(0.,d-1.)*61.)*.59;
  result+=air*halo*max(.05,dot(vec3(uv/max(d,.001),0.),sun)+.17);
  if(d<1.) {
    vec3 n=vec3(uv,sqrt(1.-d*d));
    vec3 pt=n;
    pt.xz=roll(t*.116)*pt.xz;
    float lighting=max(0.,dot(n,sun));
    float spec=pow(max(0.,dot(n,normalize(sun+vec3(0.,0.,1.)))),54.);
    vec3 surface;
    if(rings) {
      float clouds=terrain(pt*vec3(4.,9.,4.));
      float band=uv.y+.11*clouds;
      float swirl=noise2(vec2(band*14.,11.))*.62+.28*sin(band*23.)+.1*sin(band*136.);
      surface=mix(vec3(.58,.28,.21),vec3(1.3,.98,.66),clamp(swirl+.24,0.,1.));
      surface*=.82+clouds*.34;
    } else {
      float height=terrain(pt*3.74);
      float coast=smoothstep(.54,.56,height);
      vec3 sea=mix(vec3(.026,.09,.37),vec3(.06,.62,.76),smoothstep(.42,.56,height));
      vec3 land=mix(vec3(.12,.36,.24),vec3(.57,.57,.34),smoothstep(.58,.76,height));
      surface=mix(sea,land,coast);
      surface+=vec3(1.,.98,.88)*spec*.84*(1.-coast);
      pt.xz=roll(.026*t)*pt.xz;
      pt.xz=roll(.8*pt.y)*pt.xz;
      float clouds=terrain(pt*11.6+1.41*height);
      float cover=smoothstep(.53,.73,clouds);
      cover=max(cover,smoothstep(.83,.93,abs(uv.y)+.11*clouds));
      surface=mix(surface,vec3(1.15,1.16,1.22),cover);
    }
    float rim=pow(1.-n.z,2.48);
    vec3 dusk=mix(vec3(.013,.022,.076),surface,.085);
    result=dusk+surface*pow(lighting,.68)+air*(.12*lighting+rim*(.28+1.8*lighting));
  }
  if(rings) {
    vec2 path=uv*vec2(1.,4.7);
    float r=length(path);
    if((uv.y<0. || d>1.) && r>1.19 && r<2.21) {
      float line=noise2(vec2(r*168.,0.));
      float opacityRing=.32+.56*line;
      opacityRing*=smoothstep(1.19,1.35,r)*(1.-smoothstep(2.,2.21,r));
      opacityRing*=1.-.94*smoothstep(1.7,1.72,r)*(1.-smoothstep(1.78,1.79,r));
      float brightness=.39+.3*line+.46*smoothstep(-.94,.11,-uv.x);
      result=mix(result,vec3(1.21,.87,.62)*brightness,opacityRing);
    }
  }
  return mix(back,result,opacity);
}
void main(){
  float t=clockTime;
  vec2 p=(gl_FragCoord.xy/resolution-.5)*vec2(672.,174.);
  p=roll(.037*sin(.39*t))*(p-vec2(14.*sin(t*.37),8.*sin(.47*t)));
  float phase=mod(t+6.,12.);
  float warp=exp(-pow(abs(phase-3.),2.)*.53);
  float travel=t*.52+.67*sin((t-9.)*.5235987756);
  vec3 color=galaxy(p,t)+stars(p,travel,warp);
  float age=mod(t+6.,24.);
  bool giant=age>12.;
  float z=max(.105,1.27-phase*.101);
  vec2 offset=giant?vec2(88.,23.):vec2(-90.,-39.);
  color=planet(color,p,offset/z,(giant?49.:65.)/z,t,giant,smoothstep(.35,2.5,phase));
  vec2 light=p-vec2(109.*cos(.23*t),36.+18.*cos(.31*t));
  float d=length(light);
  color+=vec3(1.,.76,.49)*(.12*exp(-.012*d)+.8*exp(-.075*d)+.68*exp(-abs(light.y)*2.-.026*abs(light.x))+1.4*exp(-.23*d));
  color+=vec3(.16,.48,.98)*warp*(.61*exp(-length(p)/80.)+.12);
  pixel=vec4(clamp(color,0.,1.),1.);
}
