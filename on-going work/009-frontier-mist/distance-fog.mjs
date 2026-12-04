export const FOG_RGB=[.43,.53,.55];
const tuning={standard:[15,34],low:[9,23]};
export function distanceFog(mode,x,y,scale,firstPerson=false){
 // Strategic zoom is still a map, not a window through the local mist.
 if(!Object.hasOwn(tuning,mode)||!firstPerson&&scale<7)return null;
 const [inner,outer]=tuning[mode];
 return {mode,x,y,inner,outer,
  sx:Math.floor(x/8)*8+4,sy:Math.floor(y/8)*8+4};
}
export function fogShown(f,x,y,pad=0,staticAnchor=false){
 if(!f)return true;
 const dx=x-(staticAnchor?f.sx:f.x),dy=y-(staticAnchor?f.sy:f.y),r=f.outer+pad;
 return dx*dx+dy*dy<=r*r;
}
export function fogOpacity(f,x,y){
 if(!f)return 0;
 const dx=x-f.x,dy=y-f.y,ds=dx*dx+dy*dy;
 if(ds<=f.inner*f.inner)return 0;
 if(ds>=f.outer*f.outer)return .96;
 const a=(Math.sqrt(ds)-f.inner)/(f.outer-f.inner);
 return .96*a*a*(3-2*a);
}
export function tintFog(f,x,y,r,g,b){
 const m=fogOpacity(f,x,y);
 return [r+(FOG_RGB[0]-r)*m,g+(FOG_RGB[1]-g)*m,b+(FOG_RGB[2]-b)*m];
}
export function fogStamp(f){
 return f?[f.mode,f.sx,f.sy].join('/'):'clear';
}
export function fogRectangle(f,x0,y0,x1,y1){
 if(!f)return true;
 return fogShown(f,Math.max(x0,Math.min(f.x,x1)),Math.max(y0,Math.min(f.y,y1)),5);
}
