// Short tabletop sounds. Keep all randomness and browser state outside the game engine.
export function makeEffects(volume) {
  let ctx, master, noise, lastTick = -1
  const level = () => Math.min(1, Math.max(0, volume()/100))
  function unlock() {
    try {
      if (!level()) return
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext
        if (!AC) return
        ctx = new AC({ latencyHint: 'interactive' })
        master = ctx.createGain()
        master.gain.value = level()
        master.connect(ctx.destination)
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
        const samples = noise.getChannelData(0)
        let seed=872
        for(let i=0;i<samples.length;i++) {
          seed=(Math.imul(seed,1664525)+1013904223)>>>0
          samples[i]=seed/2147483648-1
        }
      }
      if(ctx.state!=='running') ctx.resume().catch(()=>{})
    } catch { /* Sound is optional, including on older browsers. */ }
  }
  function play(name, amount=0, ai=false) {
    if(!master || !level() || ctx.state==='closed' || document.hidden) return
    try {
      const now=ctx.currentTime
      if(name==='tick'){
        if(now-lastTick<0.04)return
        lastTick=now
      }
      function pulse(delay, duration, start, end, strength, air=false, attack=.002) {
        const t=now+delay, gain=ctx.createGain()
        const src=air?ctx.createBufferSource():ctx.createOscillator()
        const filter=air?ctx.createBiquadFilter():src
        if(air) {
          src.buffer=noise
          filter.type='bandpass'
          filter.Q.value=.85
          src.connect(filter)
        }
        filter.frequency.setValueAtTime(start,t)
        filter.frequency.exponentialRampToValueAtTime(end,t+duration)
        gain.gain.setValueAtTime(0,t)
        gain.gain.linearRampToValueAtTime(strength*(ai ? .48 : 1),t+attack)
        gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
        filter.connect(gain)
        gain.connect(master)
        src.start(t);src.stop(t+duration+.002)
      }
      function wood(d,scale=1,power=1){
        pulse(d,.094,465*scale,248*scale,.24*power)
        pulse(d,.048,1260*scale,770*scale,.11*power)
        pulse(d,.041,2400,700,.32*power,true)
      }
      function coin(d,k){
        pulse(d,.045,4600,1700,.2,true)
        for(const [f,a] of [[1330,.125],[2250,.064],[3500,.027]])pulse(d,.21,f*k,f*k*.984,a)
      }
      switch(name) {
        case 'tick':wood(0,1.6+Math.min(40,amount)*.023,.52);break
        case 'move':pulse(0,.084,900,440,.16,true);wood(.067);break
        case 'bid':wood(0,.75);coin(.018,1);if(amount>1)coin(.081,1.13);break
        case 'money':coin(0,1);coin(.072,.9);coin(.118,1.17);break
        case 'draw':case 'card':case 'shuffle':
          for(let i=0;i<({draw:2,card:1,shuffle:5})[name];i++){
            pulse(i*.075,.14,1450+300*i,5600,.26,true,.021)
            wood(.076+i*.075,1.48,.32)
          }break
        case 'defend':wood(0,.81);wood(.094,1.26);break
        case 'dice': [0,.066,.12,.19,.249,.34,.45,.59].forEach((d,i)=>wood(d,1.1+(i%3)*.23,1-i*.095));break
        case 'warp':case 'change':case 'clean': {
          const k=name==='change' ? .64 : name==='clean'?1.7:1
          pulse(0,.52,240*k,3900*k,.34,true,.15)
          pulse(.04,.46,190*k,1000*k,.112,false,.1)
          pulse(.18,.45,980*k,175*k,.09,false,.046)
          if(name==='change')wood(.43,.56)
          break
        }
        case 'round':wood(0,1);coin(.112,.8);break
        case 'finish':pulse(0,.72,600,3650,.28,true,.17);coin(.2,.8);coin(.25,1.2);break
      }
    } catch { /* Never interrupt a turn for audio. */ }
  }
  function update(){
    unlock()
    if(master)master.gain.setTargetAtTime(level(),ctx.currentTime,.009)
    if(level())play('move')
  }
  return {unlock,play,update}
}
export function effectFor(old,next,a) {
  const t=old.queue[0]
  if(next.done)return 'finish'
  if(next.round!==old.round)return 'round'
  if(t?.kind==='butterfly')return next.queue[0]?.kind==='butterfly'?'tick':'change'
  if(t?.kind==='change')return next.queue[0]?.kind==='butterfly'?'card':'change'
  if(t?.kind==='discard')return 'card'
  if(t)return a.pass?null:'defend'
  return a.type==='end'?null:a.type
}
