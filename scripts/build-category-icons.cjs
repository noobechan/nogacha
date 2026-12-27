'use strict';
// Build-time display assets only. Never trace or replace the supplied bitmaps.
// Run with Node and sharp. No browser filters (WebKit can rasterize them at 1x).
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const root=path.resolve(__dirname,'../assets/categories');
// One 192px viewport for every usage. Compensate only for transparent
// margins and the visual weight of filled vs. open silhouettes.
const sizes={
  legend:.74,'true-legend':.74,'zero-legend':.74,collab:.74,other:.74,
  behemoth:1.08,crazed:1.02,advent:1.15,gauntlet:1.13,tower:1.02
};
async function render(name,scale){
 const ext=fs.existsSync(path.join(root,name+'.png'))?'png':'webp';
 const source=sharp(path.join(root,name+'.'+ext));
 const {data:original,info:{width,height}}=await source.clone().ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const density=ext==='png'?6:3;
 // Keep the source grid and aspect ratio. Sharpen in premultiplied alpha
 // so that transparent pixels don't add a fringe on either theme.
 const pixels=source.resize(width*density,height*density,{kernel:sharp.kernel.cubic});
 const {data,info}=await pixels.clone().ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const low=await pixels.clone().ensureAlpha().blur(density*.64).raw().toBuffer();
 const clamp=(v,max=255)=>Math.max(0,Math.min(max,Math.round(v)));
 for(let i=0;i<data.length;i+=4){
  // Limit sharpening to the local source colors so it can't introduce
  // bright outlines, especially around the five flat fills.
  const x=Math.floor((i/4%info.width+.5)/density-.5);
  const y=Math.floor((Math.floor(i/4/info.width)+.5)/density-.5);
  const left=Math.max(x,0),right=Math.min(x+1,width-1);
  const top=Math.max(y,0)*width,bottom=Math.min(y+1,height-1)*width;
  const a=data[i+3],b=low[i+3];
  const edge=a+.82*(a-b);
  for(let c=0;c<3;c++){
   const max=Math.max(original[(top+left)*4+c],original[(top+right)*4+c],
                      original[(bottom+left)*4+c],original[(bottom+right)*4+c]);
   const value=data[i+c]*a;
   data[i+c]=edge>0?clamp((value+.82*(value-low[i+c]*b))/edge,max):0;
  }
  data[i+3]=clamp(edge);
 }
 const src=await sharp(data,{raw:info}).webp({lossless:true}).toBuffer();
 const size=192*scale,offset=Number(((192-size)/2).toFixed(2));
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="192" height="192" viewBox="0 0 192 192">
  <!-- Scaled from ${name}.${ext} by scripts/build-category-icons.cjs -->
  <image x="${offset}" y="${offset}" width="${size.toFixed(2)}" height="${size.toFixed(2)}" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/webp;base64,${src.toString('base64')}"/>
</svg>
`;
 fs.writeFileSync(path.join(root,name+'.svg'),svg);
}
Promise.all(Object.entries(sizes).map(([k,s])=>render(k,s))).catch(error=>{console.error(error);process.exitCode=1});
