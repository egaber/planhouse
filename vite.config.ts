import { cpSync,createReadStream,existsSync,mkdirSync,statSync } from 'node:fs';
import { extname,join,normalize } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig,type Plugin } from 'vite';

// The PDF reader loads these at run time, and only when a drawing needs them.
const parts:Record<string,string>={
  'pdf/cmaps':'node_modules/pdfjs-dist/cmaps',
  'pdf/fonts':'node_modules/pdfjs-dist/standard_fonts',
  'pdf/wasm':'node_modules/pdfjs-dist/wasm',
};
const types:Record<string,string>={'.wasm':'application/wasm','.mjs':'text/javascript','.js':'text/javascript','.ttf':'font/ttf'};
function runtimeFiles():Plugin{
  let out='dist';
  return {
    name:'runtime-files',
    configResolved(c){out=c.build.outDir;},
    configureServer(server){
      server.middlewares.use((req,res,next)=>{
        const url=decodeURIComponent((req.url??'').split('?')[0]);
        for(const [mount,from] of Object.entries(parts)){
          const i=url.indexOf(`/${mount}/`);
          if(i<0)continue;
          const file=join(from,normalize(url.slice(i+mount.length+2)));
          if(!file.startsWith(normalize(from))||!existsSync(file)||!statSync(file).isFile())continue;
          res.setHeader('Content-Type',types[extname(file)]??'application/octet-stream');
          createReadStream(file).pipe(res);
          return;
        }
        next();
      });
    },
    closeBundle(){
      for(const [mount,from] of Object.entries(parts)){
        const to=join(out,mount);
        mkdirSync(to,{recursive:true});
        cpSync(from,to,{recursive:true});
      }
    },
  };
}

export default defineConfig({
  base:'./',
  plugins:[react(),runtimeFiles()],
  assetsInclude:['**/*.hdr','**/*.onnx'],
  build:{target:'es2022',chunkSizeWarningLimit:2600,assetsInlineLimit:2048},
  worker:{format:'es'},
  optimizeDeps:{exclude:['onnxruntime-web']},
  server:{host:'127.0.0.1',port:5191,watch:{ignored:['**/.scratch*/**','**/tests/**','**/tools/**']}},
});
