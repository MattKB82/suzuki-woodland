export const screenVertex = `
attribute vec2 position;
varying vec2 uv;
void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}
`;

export const skyFragment = `
precision highp float;
varying vec2 uv;
uniform vec3 right,up,back,horizon,sun;
uniform sampler2D noiseMap;
uniform vec2 spread;
uniform float garage;
void main(){
  vec2 screen=(uv*2.-1.)*spread;
  vec3 ray=normalize(right*screen.x+up*screen.y-back);
  float high=clamp(ray.y,0.,1.);
  vec3 tint=mix(horizon*vec3(.72,.82,.94),vec3(.11,.25,.53),pow(high,.49));
  vec2 panorama=ray.xz*(.38/(max(high,.0)+.16));
  float cloud=texture2D(noiseMap,panorama*.68+vec2(.43,.87)).a*.73+
    texture2D(noiseMap,panorama*1.88+vec2(.71,.28)).a*.27;
  float cloudEdge=smoothstep(.48,.72,cloud)*smoothstep(.008,.11,high);
  tint=mix(tint,mix(vec3(.47,.52,.57),vec3(.96,.99,1.),smoothstep(.5,.73,cloud)),cloudEdge);
  float towards=max(0.,dot(ray,sun));
  tint+=vec3(.48,.25,.09)*pow(towards,13.);
  tint+=vec3(2.1,1.68,1.15)*smoothstep(.99965,.99990,towards);
  vec3 studio=mix(vec3(.16,.27,.35),vec3(.58,.72,.77),1.-smoothstep(0.,.68,length(uv-vec2(.5,.54))));
  gl_FragColor=vec4(mix(tint,studio,garage)/4.,1.);
}
`;

export const shadowVertex = `
attribute vec3 position;
uniform mat4 model,vp;
void main(){gl_Position=vp*model*vec4(position,1.);}
`;

export const shadowFragment = `
precision highp float;
void main(){
  vec3 depth=fract(gl_FragCoord.z*vec3(1.,255.,65025.));
  depth.xy-=depth.yz/255.;
  gl_FragColor=vec4(depth,1.);
}
`;

export const surfaceVertex = `
attribute vec3 position,normal,color;
uniform mat4 model,vp,lightVP,mirrorVP;
varying vec3 point,normalWorld,colour;
varying vec4 lightPoint,mirrorPoint;
void main(){
  vec4 w=model*vec4(position,1.);
  point=w.xyz;
  normalWorld=mat3(model)*normal;
  colour=color;
  lightPoint=lightVP*vec4(w.xyz+normalize(normalWorld+vec3(0.,.0001,0.))*.065,1.);
  mirrorPoint=mirrorVP*w;
  gl_Position=vp*w;
}
`;

export const surfaceFragment = `
precision highp float;
uniform sampler2D materialMap,shadowMap,mirror;
uniform vec3 eye,sun,horizon,contact;
uniform float time,clipHeight,shadowTexel,shadowEnabled,reflectionEnabled,garage;
uniform int material,trackSurface;
uniform vec3 roadColour;
varying vec3 point,normalWorld,colour;
varying vec4 lightPoint,mirrorPoint;
float shadowTap(vec2 uv,float depth){
  vec3 stored=texture2D(shadowMap,uv).rgb;
  return step(depth,dot(stored,vec3(1.,1./255.,1./65025.)));
}
float visibility(float ndl){
  if(shadowEnabled<.5) return 1.;
  vec3 s=lightPoint.xyz*.5+.5;
  if(s.x<.015||s.y<.015||s.x>.985||s.y>.985||s.z>1.||s.z<0.) return 1.;
  float depth=s.z-(.0026+.0022*(1.-ndl));
  float t=shadowTexel*1.45;
  float amount=shadowTap(s.xy,depth)*.20;
  amount+=shadowTap(s.xy+vec2(-t,-t),depth)*.20;
  amount+=shadowTap(s.xy+vec2(-t,t),depth)*.20;
  amount+=shadowTap(s.xy+vec2(t,-t),depth)*.20;
  amount+=shadowTap(s.xy+vec2(t,t),depth)*.20;
  return mix(.30,1.,amount);
}
vec3 atmosphere(vec3 radiance,vec3 ray,float dist){
  if(garage>.5) return radiance;
  float lengthRay=min(dist,260.);
  float amount=0.;
  // Four density samples through a noisy exponential-height fog volume.
  for(int i=0;i<4;i++){
    float u=(float(i)+.5)*.25;
    vec3 p=eye+ray*(u*lengthRay);
    float cloud=texture2D(materialMap,p.xz*.003+vec2(time*.003,-time*.002)).a;
    amount+=exp(-max(p.y+3.,0.)*.065)*mix(.50,1.30,cloud);
  }
  float fog=1.-exp(-max(0.,lengthRay-13.)*amount*.00083);
  float forward=pow(max(0.,dot(ray,sun)),5.);
  vec3 scatter=horizon*vec3(.61,.70,.77)+vec3(.23,.16,.09)*forward;
  return mix(radiance,scatter,fog);
}
void main(){
  if(point.y<clipHeight) discard;
  vec3 raw=normalize(normalWorld+vec3(0.,.00001,0.));
  vec3 view=eye-point;
  float dist=max(length(view),.001);
  view/=dist;
  vec3 colourLinear=pow(max(colour,vec3(0.)),vec3(2.2));
  vec3 radiance;
  if(material==3){
    vec2 wave=texture2D(materialMap,point.xz*.18+vec2(time*.017,-time*.011)).rg-.5;
    vec2 counter=texture2D(materialMap,point.xz*.105+vec2(-time*.012,time*.013)).rg-.5;
    vec3 n=normalize(vec3((wave.x+counter.x)*.13,1.,(wave.y+counter.y)*.13));
    float edge=pow(1.-max(dot(n,view),0.),4.);
    vec2 reflectedUV=mirrorPoint.xy/max(.001,mirrorPoint.w)*.5+.5+(wave+counter)*.010;
    vec3 reflected=horizon*1.24;
    if(reflectionEnabled>.5&&mirrorPoint.w>0.&&all(greaterThan(reflectedUV,vec2(.005)))&&all(lessThan(reflectedUV,vec2(.995)))){
      reflected=texture2D(mirror,reflectedUV).rgb*4.;
    }
    vec2 p=point.xz*3.3+(wave+counter)*4.;
    float a=sin(p.x+sin(p.y*1.12+time*.9)*1.5);
    float b=sin(p.y*.87+sin(p.x*.77-time*.74)*1.7);
    float caustic=pow(clamp(1.-abs(a+b)*.7,0.,1.),7.)*.22;
    float depthFade=smoothstep(.1,.78,colour.r);
    vec3 bed=mix(vec3(.13,.117,.071),vec3(.033,.12,.122),depthFade);
    if(trackSurface==3) bed*=vec3(.95,.78,.63);
    bed+=caustic*vec3(.55,.82,.68)*(1.-depthFade*.70)*visibility(1.);
    float glint=pow(max(dot(n,normalize(sun+view)),0.),170.)*1.4;
    radiance=mix(bed,reflected*.82,.12+.74*edge)+glint*vec3(1.,.84,.58);
  }else if(material==1){
    radiance=colourLinear*3.4+vec3(.07,.14,.22);
  }else if(material==6){
    float angle=.65+.35*max(0.,dot(raw,view));
    radiance=colourLinear*vec3(3.40,1.76,1.28)*angle;
  }else{
    vec3 tangent=normalize(cross(abs(raw.y)>.75?vec3(0.,0.,1.):vec3(0.,1.,0.),raw));
    vec3 bitangent=cross(raw,tangent);
    vec2 tile=abs(raw.y)>.75?vec2(point.x,-point.z):vec2(dot(point,tangent),dot(point,bitangent));
    bool world=material==2;
    float scale=world?.86:1.45;
    vec4 map=texture2D(materialMap,tile*scale);
    vec4 large=texture2D(materialMap,tile*.095);
    float nearDetail=1.-smoothstep(22.,world?78.:43.,dist);
    float strength=(world?.75:.19)*nearDetail;
    vec2 bump=(map.rg*2.-1.)*strength;
    vec3 n=normalize(raw+tangent*bump.x+bitangent*bump.y);
    float foliage=world?smoothstep(.025,.08,colour.g-max(colour.r,colour.b)):0.;
    float road=world?smoothstep(.035,.12,colour.r-colour.g)*smoothstep(.58,.86,raw.y):0.;
    bool asphalt=trackSurface==1||trackSurface==4;
    float matchRoad=1.-smoothstep(.009,.045,distance(normalize(colour+.01),normalize(roadColour+.01)));
    if(trackSurface!=0) road=world?matchRoad*smoothstep(.60,.92,raw.y):0.;
    float textureLight=mix(.76,1.20,large.a)*mix(1.,mix(.63,1.27,map.a),nearDetail*(world?1.:.45));
    float stone=texture2D(materialMap,tile*4.2).a;
    float grit=mix(.57,1.32,smoothstep(.31,.70,stone));
    textureLight*=mix(1.,grit,road*nearDetail*.70);
    vec3 albedo=colourLinear*textureLight*mix(1.03,.78,road);
    albedo*=mix(vec3(1.),vec3(1.02,.91,.81),road);
    float roughness=clamp(mix(world?.57:.31,world?.95:.79,map.b)-road*.08,.22,.98);
    float wet=0.;
    if(asphalt){
      albedo=mix(albedo,colourLinear*mix(.86,1.24,stone)*.96,road);
      roughness=mix(roughness,.61+stone*.17,road);
    }else if(trackSurface==2){
      albedo*=mix(vec3(1.),vec3(.99,.86,.76)*mix(.83,1.16,large.a),road);
    }else if(trackSurface==3){
      wet=road*smoothstep(.38,.68,large.a)*smoothstep(.48,.94,n.y);
      roughness=mix(roughness,.97,wet);
      albedo*=1.-wet*.40;
    }
    if(world&&!asphalt){ roughness=mix(.96,.99,map.b); wet=0.; }
    float clearCoat=material==0?smoothstep(.50,.78,colour.r)*smoothstep(.28,.51,colour.g)*
      smoothstep(.17,.41,colour.r-colour.b):0.;
    if(material==5) roughness=mix(.27,.48,map.b);
    roughness=mix(roughness,.24,clearCoat*.8);
    // Material/cavity AO from the procedural height field, facing and near-ground contact.
    float ao=mix(.54,1.,smoothstep(.22,.74,map.a));
    ao=mix(1.,ao,(world?.66:.36)*nearDetail);
    ao*=mix(.73,1.,smoothstep(-.28,.79,n.y));
    float ndl=max(0.,dot(n,sun));
    float sh=visibility(ndl);
    if(world&&garage<.5){
      vec2 local=(point.xz-contact.xz-vec2(.12,-.17))*vec2(1.95,1.18);
      float grounding=(1.-smoothstep(.25,1.18,length(local)))*smoothstep(.33,.90,raw.y)*
        (1.-smoothstep(.08,.38,abs(point.y-contact.y)));
      ao*=1.-grounding*.48;
      sh*=1.-grounding*.38;
    }
    float hemi=.27+.39*max(0.,n.y);
    float spec=pow(max(0.,dot(n,normalize(view+sun))),mix(92.,8.,roughness))*(1.-roughness)*.51;
    if(world&&!asphalt) spec*=.08;
    float rim=pow(1.-max(0.,dot(n,view)),3.)*(world?.06:.25);
    float scatter=foliage*pow(max(0.,dot(view,-sun)),2.)*(.38+.62*max(0.,dot(-n,sun)));
    float envFacing=clamp(reflect(-view,n).y,0.,1.);
    vec3 env=mix(vec3(.23,.20,.14),horizon*.71,envFacing);
    float metallic=material==5?.62:0.;
    radiance=albedo*(vec3(.80,.94,1.08)*hemi*ao+vec3(1.42,1.16,.79)*ndl*sh)
      +vec3(1.,.85,.61)*spec*sh+vec3(.35,.59,.80)*rim*.30
      +albedo*vec3(1.20,1.03,.32)*scatter*.77
      +env*(metallic*(.17+rim*.34)+wet*(.09+pow(1.-max(0.,dot(n,view)),4.)*.27))*(1.-roughness)
      +vec3(1.,.89,.67)*pow(max(0.,dot(n,normalize(view+sun))),95.)*clearCoat*.56*sh;
    float marker=world?smoothstep(.08,.23,colour.b-max(colour.g,colour.r)):0.;
    radiance+=vec3(.08,.58,1.6)*marker*smoothstep(.46,.8,colour.b)*1.8;
  }
  if(material!=1) radiance=atmosphere(radiance,-view,dist);
  gl_FragColor=vec4(clamp(radiance/4.,0.,1.),1.);
}
`;

export const bloomFragment = `
precision mediump float;
varying vec2 uv;
uniform sampler2D source;
uniform vec2 stepUV;
uniform float extract;
vec3 sampleGlow(vec2 p){
  vec3 c=texture2D(source,p).rgb;
  if(extract>.5) c*=smoothstep(.39,.74,max(c.r,max(c.g,c.b)));
  return c;
}
void main(){
  vec3 glow=sampleGlow(uv)*.36;
  glow+=(sampleGlow(uv+stepUV*1.45)+sampleGlow(uv-stepUV*1.45))*.24;
  glow+=(sampleGlow(uv+stepUV*3.35)+sampleGlow(uv-stepUV*3.35))*.08;
  gl_FragColor=vec4(glow,1.);
}
`;

export const compositeFragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D scene,glow;
vec3 acesFilm(vec3 x){
  return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
}
void main(){
  vec3 light=(texture2D(scene,uv).rgb+texture2D(glow,uv).rgb*.22)*4.;
  vec3 rgb=pow(acesFilm(light*.98),vec3(1./2.2));
  float crop=smoothstep(.37,.78,length((uv-.5)*vec2(.94,1.)));
  gl_FragColor=vec4(rgb*(1.-crop*.17),1.);
}
`;
