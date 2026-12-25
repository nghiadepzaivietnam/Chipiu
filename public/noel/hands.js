function distance(a,b) {
  return Math.hypot(a.x-b.x,a.y-b.y);
}

export function poseFor(points) {
  if(!points) return 'none';
  const extended=[8,12,16,20].map(i=>distance(points[i],points[0])>1.18*distance(points[i-2],points[0]));
  const [index,middle,ring,pinky]=extended;
  const palm=distance(points[0],points[9]);
  if(distance(points[4],points[8])<palm*.27 && (middle || ring || pinky)) return 'pinch';
  if(index && middle && !ring && !pinky) return 'victory';
  if(index && !middle && !ring && !pinky) return 'point';
  if(extended.every(Boolean)) return 'open';
  if(!extended.some(Boolean)) return 'fist';
  return 'rest';
}

export async function startHands(video,signal,pose,rotate,stop) {
  const stream=await navigator.mediaDevices.getUserMedia({
    video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false
  });
  const release=()=>stream.getTracks().forEach(track=>track.stop());
  if(signal.aborted) return release();
  let detector;
  let frame;
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(frame);
    detector?.close();
    release();
    if(video.srcObject===stream) video.srcObject=null;
  },{once:true});
  stream.getVideoTracks()[0].addEventListener('ended',stop,{once:true});
  video.srcObject=stream;
  await video.play();
  const {HandLandmarker,FilesetResolver}=await import('./vision.js');
  const files=await FilesetResolver.forVisionTasks('./wasm');
  if(signal.aborted) return;
  detector=await HandLandmarker.createFromOptions(files,{
    baseOptions:{modelAssetPath:'./hand.task'},runningMode:'VIDEO',numHands:1
  });
  if(signal.aborted) return detector.close();

  let previousX,previousTime=-1,lastVideo=-1,heldSince=0;
  let candidate,stable;
  function detect(now) {
    if(signal.aborted) return;
    frame=requestAnimationFrame(detect);
    if(now-previousTime<70 || video.readyState<2 || lastVideo===video.currentTime) return;
    previousTime=now;
    lastVideo=video.currentTime;
    const points=detector.detectForVideo(video,now).landmarks[0];
    const x=points ? 1-points[9].x : undefined;
    if(x!==undefined && previousX!==undefined) rotate((x-previousX)*4);
    previousX=x;
    const next=poseFor(points);
    if(next!==candidate) {
      candidate=next;
      heldSince=now;
    }
    if(now-heldSince>180 && stable!==candidate) {
      stable=candidate;
      pose(stable,x);
    }
  }
  frame=requestAnimationFrame(detect);
}
