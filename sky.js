import {Mesh} from './render.js?v=100';

export function buildClouds(renderer){
  const clouds=new Mesh();
  for(let i=0;i<23;i++){
    const angle=i*2.39996;
    const radius=115+(i%7)*29;
    const x=Math.cos(angle)*radius,z=Math.sin(angle)*radius;
    const altitude=42+(i%5)*11;
    const size=11+(i%4)*3.6;
    for(let part=0;part<5;part++){
      const offset=part-2;
      clouds.ellipsoid(x+offset*size*.7,altitude+Math.cos(offset)*size*.23,
        z+Math.sin(i+part)*size*.39,size*(.9+part%2*.2),size*(.22+part%3*.065),
        size*.61,0xf5fbff,9,5);
    }
  }
  return renderer.upload(clouds,1);
}
