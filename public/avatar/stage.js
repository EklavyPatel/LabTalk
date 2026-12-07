const notify = state => parent.postMessage({ type:'saathi-avatar', state }, location.origin)
let mood = 'idle'
let waveStarted = -Infinity
let lookTarget = null
addEventListener('message', event => {
  if(event.origin !== location.origin || event.source !== parent)return
  if(event.data?.type === 'saathi-pose' && ['idle','speaking','listening','thinking'].includes(event.data.mood)){
    mood=event.data.mood
  }
  if(event.data?.type === 'saathi-wave')waveStarted=performance.now()
  if(event.data?.type === 'saathi-look'){
    const target=event.data.target
    lookTarget=target&&Number.isFinite(target.x)&&Number.isFinite(target.y)
      ?{x:Math.max(0,Math.min(1,target.x)),y:Math.max(0,Math.min(1,target.y))}
      :null
  }
})
try {
  const [THREE,{GLTFLoader},{MeshoptDecoder}] = await Promise.all([
    import('three'),import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js')
  ])
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const gltf=await loader.loadAsync('./doctor.glb')
  const avatar=gltf.scene
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true})
  renderer.domElement.addEventListener('webglcontextlost',()=>notify('unavailable'),{once:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75))
  renderer.setClearColor(0x000000,0)
  renderer.toneMapping=THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.28
  document.body.append(renderer.domElement)
  const scene=new THREE.Scene()
  scene.add(avatar,new THREE.HemisphereLight(0xfff6f1,0x8e81ae,2.0))
  function light(color,power,x,y,z){
    const source=new THREE.DirectionalLight(color,power)
    source.position.set(x,y,z)
    scene.add(source)
  }
  light(0xfff2eb,2.2,-2,4,3)
  light(0xd8d6ff,1.1,3,2,-3)
  const camera=new THREE.PerspectiveCamera(30,1,0.01,100)
  const bounds=new THREE.Box3().setFromObject(avatar)
  const center=bounds.getCenter(new THREE.Vector3())
  const height=bounds.max.y-bounds.min.y
  const bones=new Map()
  const faces=[]
  avatar.traverse(node=>{
    if(node.isBone) bones.set(node.name.toLowerCase().replace(/[^a-z0-9]/g,''),node)
    if(node.morphTargetDictionary&&node.morphTargetInfluences){
      const names=Object.entries(node.morphTargetDictionary)
      const find=(pattern)=>names.find(([name])=>pattern.test(name))?.[1]
      faces.push({
        values:node.morphTargetInfluences,
        mouth:find(/(?:jaw.?open|viseme.?aa|mouth.?open)$/i),
        smile:find(/mouth.?smile.?left$/i),
        smileRight:find(/mouth.?smile.?right$/i),
        blink:find(/(?:eye.?blink.?left|blink.?left|blink)$/i),
        blinkRight:find(/(?:eye.?blink.?right|blink.?right)$/i)
      })
    }
  })
  const bone=name=>[...bones].find(([key])=>key.endsWith(name))?.[1]
  const head=bone('head')
  const neck=bone('neck')??head
  const neutral=neck?.quaternion.clone()
  const initial=new Map()
  for(const side of ['l','r']){
    for(const part of ['upperarm','forearm','hand']){
      const joint=bone(side+part)
      if(joint)initial.set(joint,joint.quaternion.clone())
    }
  }
  // The head's forward direction determines the view even when a source uses -Z.
  const headCenter=head?.getWorldPosition(new THREE.Vector3())
  const toes=bone('ltoe0')??bone('rtoe0')
  const ankle=bone('lfoot')??bone('rfoot')
  const forward=toes&&ankle&&toes.getWorldPosition(new THREE.Vector3()).z<ankle.getWorldPosition(new THREE.Vector3()).z ? -1 : 1
  const eyeY=headCenter?.y??bounds.min.y+height*.88
  const faceOnScreen=new THREE.Vector3()
  const worldUp=new THREE.Vector3(0,1,0)
  const cameraRight=new THREE.Vector3()
  function resize(){
    const width=innerWidth,heightPx=innerHeight
    renderer.setSize(width,heightPx)
    camera.aspect=width/Math.max(heightPx,1)
    const distance=height*1.13*Math.max(1,0.84/camera.aspect)
    camera.position.set(center.x-height*.055,eyeY-height*.14,center.z+distance*forward)
    camera.lookAt(center.x,eyeY-height*.15,center.z)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    faceOnScreen.set(headCenter?.x??center.x,eyeY+height*.04,(headCenter?.z??center.z)+height*.035*forward).project(camera)
    cameraRight.setFromMatrixColumn(camera.matrixWorld,0).normalize()
  }
  addEventListener('resize',resize)
  resize()
  const down=new THREE.Vector3()
  const baseDirection=new THREE.Vector3()
  const parentRotation=new THREE.Quaternion()
  const aimRotation=new THREE.Quaternion()
  function aim(joint,child,x,y,z){
    if(!joint||!child||!joint.parent)return
    joint.quaternion.copy(initial.get(joint))
    joint.parent.getWorldQuaternion(parentRotation).invert()
    baseDirection.copy(child.position).normalize().applyQuaternion(joint.quaternion)
    down.set(x,y,z).normalize().applyQuaternion(parentRotation)
    aimRotation.setFromUnitVectors(baseDirection,down)
    joint.quaternion.premultiply(aimRotation)
    joint.updateMatrixWorld(true)
  }
  const armData=['l','r'].map((side,index)=>({
    upper:bone(side+'upperarm'),fore:bone(side+'forearm'),hand:bone(side+'hand'),middleFinger:bone(side+'finger2'),side:index===0?1:-1
  }))
  if(armData.every(arm=>arm.upper)){
    const [left,right]=armData
    const leftX=left.upper.getWorldPosition(new THREE.Vector3()).x
    const rightX=right.upper.getWorldPosition(new THREE.Vector3()).x
    left.side=leftX>rightX?1:-1
    right.side=-left.side
  }
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  const neckParentInverse=new THREE.Quaternion()
  const yawRotation=new THREE.Quaternion()
  const pitchRotation=new THREE.Quaternion()
  const neckUp=new THREE.Vector3()
  const neckRight=new THREE.Vector3()
  let talk=0,listening=0,lastFrame=0,lookYaw=0,lookPitch=0
  renderer.setAnimationLoop(now=>{
    if(now-lastFrame<33 || document.hidden)return
    lastFrame=now
    const time=now/1000
    const sinceWave=(now-waveStarted)/1000
    const greeting=reduce.matches?0:THREE.MathUtils.smoothstep(sinceWave,0,.45)*(1-THREE.MathUtils.smoothstep(sinceWave,1.8,2.55))
    const sway=Math.sin(sinceWave*11)||0
    const mix=THREE.MathUtils.lerp
    talk+=((mood==='speaking'&&!reduce.matches ? 1 : 0)-talk)*.2
    listening+=((mood==='listening'&&!reduce.matches ? 1 : 0)-listening)*.13
    for(const [index,arm] of armData.entries()){
      const beat=talk*(.53+.28*Math.sin(time*3.3+index*1.4))
      const wave=index===1?greeting:0
      aim(arm.upper,arm.fore,arm.side*mix(.23+beat*.24,.64,wave),mix(-1,-.38,wave),mix(.07,.29,wave)*forward)
      aim(arm.fore,arm.hand,arm.side*mix(.04+beat*.28,.18+.23*sway,wave),mix(-1+beat*2.55,1,wave),mix(.09+beat*.93,.19,wave)*forward)
      if(arm.hand){
        arm.hand.quaternion.copy(initial.get(arm.hand))
        if(wave>0){
          const natural=arm.middleFinger?.getWorldPosition(new THREE.Vector3()).sub(arm.hand.getWorldPosition(new THREE.Vector3())).normalize()
          if(natural)aim(arm.hand,arm.middleFinger,mix(natural.x,arm.side*(.25+.52*sway),wave),mix(natural.y,1,wave),mix(natural.z,.13*forward,wave))
        }
      }
    }
    if(neck&&neutral){
      neck.quaternion.copy(neutral)
      neck.rotateX(listening*.10+talk*Math.sin(time*2.5)*.03+greeting*.095*(Math.sin(sinceWave*3.2)||0))
      neck.rotateY(talk*Math.sin(time*2.1)*.065)
      neck.rotateZ(greeting*.095)
      const target=reduce.matches?null:lookTarget
      const horizontal=target?target.x-(faceOnScreen.x+1)/2:0
      const vertical=target?target.y-(1-faceOnScreen.y)/2:0
      const proximity=target?1-THREE.MathUtils.smoothstep(Math.hypot(horizontal,vertical),.26,.78):0
      lookYaw=mix(lookYaw,THREE.MathUtils.clamp(horizontal*2.1,-.36,.36)*proximity,reduce.matches?1:.18)
      lookPitch=mix(lookPitch,THREE.MathUtils.clamp(vertical*1.35,-.20,.20)*proximity,reduce.matches?1:.18)
      if(neck.parent&&(Math.abs(lookYaw)>.001||Math.abs(lookPitch)>.001)){
        neck.parent.getWorldQuaternion(neckParentInverse).invert()
        neckUp.copy(worldUp).applyQuaternion(neckParentInverse)
        neckRight.copy(cameraRight).applyQuaternion(neckParentInverse)
        yawRotation.setFromAxisAngle(neckUp,lookYaw)
        pitchRotation.setFromAxisAngle(neckRight,lookPitch)
        neck.quaternion.premultiply(yawRotation).premultiply(pitchRotation)
      }
    }
    for(const face of faces){
      if(face.mouth!==undefined)face.values[face.mouth]=talk*(.23+.30*Math.abs(Math.sin(time*11)))
      if(face.smile!==undefined)face.values[face.smile]=(.23+greeting*.31)
      if(face.smileRight!==undefined)face.values[face.smileRight]=(.23+greeting*.31)
      const blink=!reduce.matches&&time%4.2>4.06?.86:0
      if(face.blink!==undefined)face.values[face.blink]=blink
      if(face.blinkRight!==undefined)face.values[face.blinkRight]=blink
    }
    renderer.render(scene,camera)
  })
  renderer.render(scene,camera)
  notify('ready')
}catch{
  notify('unavailable')
}
