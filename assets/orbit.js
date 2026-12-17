(() => {
    const host = document.querySelector('.lab main header') || document.querySelector('.hero .hero-grid')?.closest('.hero');
    if (!host) return;
    const mode = document.body.dataset.page;
    const canvas = document.createElement('canvas');
    canvas.className = 'orbit';
    canvas.setAttribute('aria-hidden','true');
    host.prepend(canvas);
    const ctx = canvas.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let on = false, timer, frame, last = 0, t = 0, x = 0, y = 0, tx = 0, ty = 0;
    function draw() {
        const w = canvas.clientWidth, h = canvas.clientHeight, small = innerWidth < 720;
        if (!w || !h) return;
        const d = small ? 1 : Math.min(1.4,devicePixelRatio);
        if (canvas.width !== Math.round(w*d) || canvas.height !== Math.round(h*d)) {
            canvas.width = Math.round(w*d); canvas.height = Math.round(h*d);
        }
        x += (tx-x)*.15; y += (ty-y)*.15;
        ctx.setTransform(d,0,0,d,0,0);
        ctx.clearRect(0,0,w,h);
        ctx.translate(w/2+x*15,h/2+y*12);
        const r = Math.min(w*.45,h*.46);
        const ink = ctx.createLinearGradient(-w/2,0,w/2,0);
        ink.addColorStop(0,'#00c6fb'); ink.addColorStop(.5,'#2467ee'); ink.addColorStop(1,'#9871ff');
        ctx.fillStyle = ctx.strokeStyle = ink;
        function dot(a,b,size) {
            ctx.beginPath();ctx.arc(a,b,size,0,Math.PI*2);ctx.fill();
        }
        if (mode === 'status') {
            ctx.globalAlpha = .36;
            for(let i=1;i<=5;i++) {
                ctx.beginPath();ctx.arc(0,0,r*i/5,0,Math.PI*2);ctx.stroke();
            }
            for(let i=0;i<18;i++) {
                const a = i*2.4, radius = r*(.2+i/24);
                ctx.globalAlpha = .32+.65*Math.pow(Math.max(0,Math.cos(a-t)),8);
                dot(radius*Math.cos(a),radius*Math.sin(a),2+i%3);
            }
            ctx.rotate(t);
            for(let i=0;i<24;i++) {
                ctx.globalAlpha = .4-i*.016;
                ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,r,-.045,0);ctx.fill();ctx.rotate(-.04);
            }
        } else if (mode === 'arena') {
            for (const side of [-1,1]) for(let i=0;i<(small?10:20);i++) {
                const amp = side*r*(.5+.36*Math.sin(t+i*.12));
                ctx.globalAlpha = .42;
                ctx.beginPath();ctx.moveTo(-w/2,amp);
                ctx.bezierCurveTo(-w*.14,amp,w*.14,-amp,w/2,-amp);ctx.stroke();
                const u = (t*.6+i*.13)%1;
                dot(side*w*.48*(1-u),amp*Math.sin((1-u)*1.57)*-side,1.8);
            }
            dot(0,0,6+Math.sin(t)*2);
        } else {
            ctx.rotate(-.24+.12*Math.sin(t*.5)+x*.1);
            for(let i=0;i<(small?12:28);i++) {
                const angle = .26*Math.sin(i*.11+t*.54);
                const a = w*(.36+.075*Math.sin(i*.1+t*.3)), b = r*(.3+.016*i);
                ctx.globalAlpha = .35;
                ctx.beginPath();ctx.ellipse(0,0,a,b,angle,0,Math.PI*2);ctx.stroke();
                ctx.save();ctx.rotate(angle);ctx.globalAlpha=.9;dot(a*Math.cos(i*5+t),b*Math.sin(i*5+t),1.5+i%3);ctx.restore();
            }
        }
    }
    function loop(now) {
        if (now-last >= (innerWidth<720?65:40)) {
            t += Math.min(now-last,80)*(document.body.classList.contains('scanning')?.003:.00085);
            last=now;draw();
        }
        frame=requestAnimationFrame(loop);
    }
    function sync() {
        cancelAnimationFrame(frame);
        if (!on || document.hidden || timer) return;
        if (reduced.matches) draw(); else frame=requestAnimationFrame(loop);
    }
    new IntersectionObserver(([e])=>{on=e.isIntersecting;sync();}).observe(canvas);
    new ResizeObserver(sync).observe(canvas);
    document.addEventListener('visibilitychange',sync);
    reduced.addEventListener('change',sync);
    window.addEventListener('scroll',()=>{
        cancelAnimationFrame(frame);clearTimeout(timer);
        timer=setTimeout(()=>{timer=null;sync();},160);
    },{passive:true});
    host.addEventListener('pointermove',e=>{
        if(timer || reduced.matches) return;
        const box=host.getBoundingClientRect();
        tx=2*(e.clientX-box.left)/box.width-1;ty=2*(e.clientY-box.top)/box.height-1;
    },{passive:true});
    host.onpointerleave=()=>{tx=ty=0;};
})();
