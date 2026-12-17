(() => {
    const sky = document.querySelector('#sky');
    const canvas = sky.querySelector('canvas'), ctx = canvas.getContext('2d');
    const motion = document.querySelector('#motion');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const {sin, cos, PI} = Math;
    let paused = reduced.matches, visible = true, frame, last = 0, time = 0;
    let x = 0, y = 0, tx = 0, ty = 0;
    const dust = Array.from({length:520}, () => [Math.random()*PI*2, Math.random(), Math.random()]);
    function draw() {
        const w = canvas.clientWidth, h = canvas.clientHeight, mobile = w <= 760;
        const scale = Math.min(devicePixelRatio, mobile ? 1 : 1.25);
        if (canvas.width !== Math.round(w*scale) || canvas.height !== Math.round(h*scale)) {
            canvas.width = Math.round(w*scale);
            canvas.height = Math.round(h*scale);
        }
        const dark = document.documentElement.dataset.theme === 'dark';
        const mode = Number(sky.dataset.index);
        const r = mobile ? (h-255)*.39 : Math.min(w*.184,h*.375);
        ctx.setTransform(scale,0,0,scale,0,0);
        ctx.clearRect(0,0,w,h);
        ctx.translate(mobile ? w/2 : w*.742, mobile ? h-(h-255)*.53 : h*.485);
        ctx.rotate(-.42 + .24*y + mode*.48);
        const gradient = ctx.createLinearGradient(-r,-r,r,r);
        gradient.addColorStop(0,dark?'#96eaff':'#009bf3');
        gradient.addColorStop(.42,dark?'#4984ff':'#103fc3');
        gradient.addColorStop(.7,dark?'#bdefff':'#39baff');
        gradient.addColorStop(1,dark?'#887aff':'#5945e4');
        ctx.strokeStyle = ctx.fillStyle = gradient;
        const n = mobile ? 55 : 96;
        // Project rippling latitudes through a second, twisting axis.
        for (let i=0;i<n;i++) {
            const u = PI*(i+.5)/n, a = cos(u), b = sin(u);
            ctx.beginPath();
            ctx.lineWidth = mobile ? .62 : .85;
            ctx.globalAlpha = .28+.42*cos(u*5+time)**2;
            for (let j=0;j<=144;j++) {
                const v = PI*j/72, phase = v*(mode+2)+time+u*4;
                const ripple = b*(1+.16*sin(phase)+.08*cos(3*u-v*3+time));
                const twist = a*.72 + .4*sin(time*.55)+x*.7;
                const X = ripple*cos(v), Z = ripple*sin(v);
                const Y = a+.18*b*sin(phase+u+time*.5);
                ctx.lineTo(r*(X*cos(twist)-Y*sin(twist)),r*((X*sin(twist)+Y*cos(twist))*.84 + Z*(.48+y*.3)));
            }
            ctx.stroke();
        }
        for (let k=0;k<3;k++) {
            ctx.globalAlpha = .34;
            ctx.beginPath();
            ctx.ellipse(0,0,r*(1.6+k*.16),r*(.32+k*.065),.06*k+.12*x,0,PI*2);
            ctx.stroke();
        }
        for (const [angle,d,size] of dust) {
            const v = angle+time*(.14+size*.08), distance = r*(.82+d*d*1.35);
            const s = (mobile?1.6:2.5)*size;
            ctx.globalAlpha = (.2+.8*size)*(1-d*.65);
            ctx.fillRect(distance*cos(v),distance*sin(v)*(.94-d*.52),s,s);
        }
    }
    function tick(now) {
        const delta = now-last;
        if (delta >= (canvas.clientWidth <= 760 ? 66 : 48)) {
            last = now;
            time += Math.min(delta,80)*.00055;
            x += (tx-x)*.09;
            y += (ty-y)*.09;
            draw();
        }
        frame = requestAnimationFrame(tick);
    }
    function update() {
        cancelAnimationFrame(frame);
        motion.textContent = paused ? '播放' : '暂停';
        if (scrolling || !visible || document.hidden) return;
        draw();
        if (!paused) frame = requestAnimationFrame(tick);
    }
    let scrolling;
    window.addEventListener('scroll', () => {
        cancelAnimationFrame(frame);
        clearTimeout(scrolling);
        scrolling = setTimeout(() => { scrolling = null; update(); }, 160);
    }, {passive:true});
    function point(event) {
        tx = 2*event.offsetX/canvas.clientWidth-1;
        ty = 2*event.offsetY/canvas.clientHeight-1;
    }
    canvas.onpointermove = canvas.onpointerdown = point;
    canvas.onpointerleave = () => { tx = ty = 0; };
    motion.onclick = () => { paused = !paused; update(); };
    reduced.onchange = () => { paused = reduced.matches; update(); };
    document.addEventListener('visibilitychange',update);
    new ResizeObserver(update).observe(canvas);
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); }).observe(canvas);
    const observer = new MutationObserver(update);
    observer.observe(sky,{attributeFilter:['data-index']});
    observer.observe(document.documentElement,{attributeFilter:['data-theme']});
    update();
})();
