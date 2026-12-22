export type CinemaManifest={frameCount:number;desktop:{width:number;height:number;directory:string};mobile:{width:number;height:number;directory:string}}
/** Bounded decoded-frame cache. Only the most recent scroll target may repaint. */
export function mountCinemaSequence(canvas:HTMLCanvasElement,manifest:CinemaManifest,mobile:boolean,onReady:()=>void){
 const variant=mobile?manifest.mobile:manifest.desktop,limit=mobile?12:18,cache=new Map<number,HTMLImageElement>(),pending=new Set<number>(),failed=new Set<number>()
 let queue:number[]=[]
 let alive=true,target=0,active=0,ready=false,frame=0
 const context=canvas.getContext('2d',{alpha:false});if(!context||manifest.frameCount<1)return {seek:(_:number)=>{},dispose:()=>{}}
 canvas.width=variant.width;canvas.height=variant.height
 function draw(index:number){const image=cache.get(index);if(!image||!alive)return;context!.drawImage(image,0,0,canvas.width,canvas.height);cache.delete(index);cache.set(index,image);if(!ready){ready=true;onReady()}}
 function scheduleDraw(){if(frame)return;frame=requestAnimationFrame(()=>{frame=0;if(cache.has(target))draw(target)})}
 function pump(){while(alive&&active<3&&queue.length){const index=queue.shift()!;if(cache.has(index)||pending.has(index)||failed.has(index))continue;active++;pending.add(index);const image=new Image();image.decoding='async';image.onload=()=>{active--;pending.delete(index);if(!alive)return;cache.set(index,image);while(cache.size>limit){const oldest=cache.keys().next().value;if(oldest===undefined)break;cache.delete(oldest)}if(index===target)scheduleDraw();pump()};image.onerror=()=>{active--;pending.delete(index);failed.add(index);if(alive)pump()};image.src=`${variant.directory}/${String(index).padStart(4,'0')}.webp`}}
 return {seek(index:number){target=Math.max(0,Math.min(manifest.frameCount-1,index));if(cache.has(target))scheduleDraw();queue=[target,target+1,target-1,target+2,target-2].filter(i=>i>=0&&i<manifest.frameCount&&!failed.has(i));pump()},dispose(){alive=false;cancelAnimationFrame(frame);queue=[];cache.clear();pending.clear()}}
}
