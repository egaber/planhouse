type Bytes=Uint8Array<ArrayBuffer>;
/**
 * Most bytes in one document. Firestore takes 1 MiB, but gives up on a request after 15 seconds,
 * and a phone with a weak signal must be able to send one in that time.
 */
export const chunkSize=500_000;

export const split=(data:Bytes,size=chunkSize):Bytes[]=>
  Array.from({length:Math.ceil(data.length/size)},(_,i)=>data.subarray(i*size,(i+1)*size));
const through=async(data:BlobPart[],by:CompressionStream|DecompressionStream)=>new Uint8Array(await new Response(new Blob(data).stream().pipeThrough(by)).arrayBuffer());
/** A house written as JSON shrinks to about a tenth. */
export const pack=async(value:unknown)=>split(await through([JSON.stringify(value)],new CompressionStream('gzip')));
export const unpack=async<T>(parts:Bytes[])=>JSON.parse(new TextDecoder().decode(await through(parts,new DecompressionStream('gzip')))) as T;
/** Equal content has the same name, so what is already on the server is not sent again. */
export const nameOf=async(data:Bytes)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)).subarray(0,16),b=>b.toString(16).padStart(2,'0')).join('');
