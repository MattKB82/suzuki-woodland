// Packed procedural material texture: tangent normal XY, roughness, height/AO.
export function makeMaterialPixels(size=128){
  let state=775193;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const layers=[4,8,16,32,64].map(n=>({n,data:Array.from({length:n*n},random)}));
  const lerp=(a,b,t)=>a+(b-a)*t;
  function sample({n,data},u,v){
    const x=u*n,y=v*n, i=Math.floor(x),j=Math.floor(y);
    const sq=t=>t*t*(3-2*t);
    const h=(a,b)=>data[((b%n+n)%n)*n+(a%n+n)%n];
    return lerp(lerp(h(i,j),h(i+1,j),sq(x-i)),lerp(h(i,j+1),h(i+1,j+1),sq(x-i)),sq(y-j));
  }
  const height=(u,v)=>layers.reduce((sum,layer,k)=>sum+sample(layer,u,v)*[.15,.18,.22,.25,.20][k],0);
  const encode=value=>Math.round(Math.max(0,Math.min(1,value))*255);
  const pixels=new Uint8Array(size*size*4), stride=1/size;
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const u=x*stride,v=y*stride,h=height(u,v), index=(y*size+x)*4;
    const dx=(height(u+stride,v)-height(u-stride,v))*2.4;
    const dy=(height(u,v+stride)-height(u,v-stride))*2.4;
    const length=Math.hypot(dx,dy,1);
    pixels[index]=encode(.5-.5*dx/length);
    pixels[index+1]=encode(.5-.5*dy/length);
    pixels[index+2]=encode(.49+h*.48+(sample(layers[3],u,v)-.5)*.22);
    pixels[index+3]=encode(h);
  }
  return pixels;
}
