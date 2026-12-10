(() => {
  'use strict';
  const canvas=document.querySelector('#game'), option=document.querySelector('#recordRun');
  const result=document.querySelector('#recordResult'), status=document.querySelector('#recordStatus');
  const share=document.querySelector('#shareRecording'), download=document.querySelector('#downloadRecording');
  let recorder=null, stream=null, video=null, url=null, generation=0;
  function start(){
    generation++;const current=generation;
    result.classList.add('hidden');video=null;if(url)URL.revokeObjectURL(url);url=null;
    if(!option.checked)return;
    try{
      if(!canvas.captureStream||!window.MediaRecorder)throw new Error('Video recording is not supported by this browser.');
      stream=canvas.captureStream(30);
      const type=['video/mp4','video/webm;codecs=vp8','video/webm'].find(x=>MediaRecorder.isTypeSupported(x));
      recorder=type?new MediaRecorder(stream,{mimeType:type}):new MediaRecorder(stream);
      const chunks=[],active=recorder,activeStream=stream;
      active.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      active.onstop=()=>{
        activeStream.getTracks().forEach(t=>t.stop());
        if(current!==generation)return;
        if(!chunks.length){status.textContent='No video was captured. Try another browser.';result.classList.remove('hidden');return;}
        const mime=active.mimeType||chunks[0].type||'video/webm',ext=mime.includes('mp4')?'mp4':'webm';
        video=new File(chunks,`rushling-run.${ext}`,{type:mime});url=URL.createObjectURL(video);
        download.href=url;download.download=video.name;status.textContent='Your video stays on this device until you choose to share it.';
        share.hidden=!(navigator.share&&navigator.canShare&&navigator.canShare({files:[video]}));download.hidden=false;result.classList.remove('hidden');
      };
      active.start(1000);
    }catch(e){if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;recorder=null;status.textContent=e.message||'Video recording could not start.';share.hidden=true;download.hidden=true;result.classList.remove('hidden');}
  }
  function stop(){if(recorder&&recorder.state!=='inactive')recorder.stop();recorder=null;stream=null;}
  share.addEventListener('click',async()=>{if(!video)return;try{await navigator.share({files:[video],title:'My Rushling Run game'});}catch(e){if(e.name!=='AbortError')status.textContent='Sharing is unavailable. Download the video instead.';}});
  window.runRecording={start,stop};
})();
