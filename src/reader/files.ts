/** Pictures out of the files that people have: photographs, scans, screenshots and PDF drawings. */
export interface Page {name:string;/** Page of a PDF, from 1. */page?:number;picture:ImageBitmap;/** Pixels per metre of paper, where the size of the sheet is known. */paper?:number}

const largest=7000,pages=24;
const pdf=(f:File)=>f.type==='application/pdf'||/\.pdf$/i.test(f.name),heic=(f:File)=>/image\/hei[cf]/.test(f.type)||/\.hei[cf]$/i.test(f.name);
export const accepts='image/*,.pdf,application/pdf';
export const readable=(f:File)=>pdf(f)||f.type.startsWith('image/')||/\.(png|jpe?g|webp|gif|bmp|avif|svg|tiff?|hei[cf])$/i.test(f.name);

export async function pagesOf(file:File,progress:(share:number)=>void=()=>{}):Promise<Page[]>{
  const name=file.name.replace(/\.[^.]+$/,'');
  if(pdf(file))return pdfPages(file,name,progress);
  if(file.type==='image/svg+xml'||/\.svg$/i.test(file.name))return [{name,picture:await drawnSvg(file)}];
  let picture:ImageBitmap;
  try{picture=await createImageBitmap(file,{imageOrientation:'from-image'});}
  catch{
    throw new Error(heic(file)?`This browser cannot open HEIC photographs. Save “${file.name}” as JPEG and add it again.`
      :/\.tiff?$/i.test(file.name)?`Browsers cannot open TIFF files. Save “${file.name}” as PNG or PDF and add it again.`
      :`“${file.name}” is not a picture that this browser can open.`);
  }
  if(Math.min(picture.width,picture.height)<240){picture.close();throw new Error(`“${file.name}” is too small to read. Use a picture at least 800 pixels wide.`);}
  return [{name,picture:await limited(picture)}];
}
/** Very large scans are more than the reader needs. */
async function limited(p:ImageBitmap):Promise<ImageBitmap>{
  const k=largest/Math.max(p.width,p.height);
  if(k>=1)return p;
  const small=await createImageBitmap(p,{resizeWidth:Math.round(p.width*k),resizeHeight:Math.round(p.height*k),resizeQuality:'high'});
  p.close();
  return small;
}
async function drawnSvg(file:File):Promise<ImageBitmap>{
  const url=URL.createObjectURL(file);
  try{
    const image=new Image();
    image.src=url;
    await image.decode();
    const w=image.naturalWidth||1000,h=image.naturalHeight||1000,k=Math.min(4,2800/Math.max(w,h)),c=new OffscreenCanvas(Math.round(w*k),Math.round(h*k)),g=c.getContext('2d')!;
    g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(image,0,0,c.width,c.height);
    return c.transferToImageBitmap();
  }catch{throw new Error(`“${file.name}” is not a drawing that this browser can open.`);}
  finally{URL.revokeObjectURL(url);}
}
/** The build for older browsers: without it they lose the fonts of a drawing, and with them its titles and sizes. */
async function pdfPages(file:File,name:string,progress:(share:number)=>void):Promise<Page[]>{
  const [lib,{default:work}]=await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'),import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]),base=new URL('./pdf/',document.baseURI).href;
  lib.GlobalWorkerOptions.workerSrc=work;
  const task=lib.getDocument({data:await file.arrayBuffer(),cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'fonts/',wasmUrl:base+'wasm/'});
  let doc;
  try{doc=await task.promise;}
  catch(e){
    const locked=e instanceof Error&&e.name==='PasswordException';
    throw new Error(locked?`“${file.name}” is protected with a password. Remove it and add the file again.`:`“${file.name}” cannot be opened as a PDF.`);
  }
  const out:Page[]=[],count=Math.min(pages,doc.numPages);
  try{
    for(let i=1;i<=count;i++){
      const page=await doc.getPage(i),one=page.getViewport({scale:1});
      // Drawings at 1:100 have about 80 pixels to the metre at 200 dots an inch.
      const scale=Math.min(200/72,largest/Math.max(one.width,one.height)),viewport=page.getViewport({scale:Math.max(scale,2000/Math.max(one.width,one.height))}),canvas=document.createElement('canvas');
      canvas.width=Math.round(viewport.width);canvas.height=Math.round(viewport.height);
      await page.render({canvas,viewport,background:'#ffffff'}).promise;
      out.push({name:doc.numPages>1?`${name} · ${i}`:name,page:i,picture:await createImageBitmap(canvas),paper:canvas.width/(one.width/72*.0254)});
      canvas.width=canvas.height=0;
      page.cleanup();
      progress(i/count);
    }
  }finally{await task.destroy();}
  return out;
}
