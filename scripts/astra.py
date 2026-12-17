"""Run with python scripts/astra.py to regenerate the orbital illustration."""
from pathlib import Path
from random import Random

rng = Random(63)
svg = ['''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 240">
<defs>
<radialGradient id="mist"><stop stop-color="#73daff"/><stop offset="1" stop-color="#408aff" stop-opacity="0"/></radialGradient>
<radialGradient id="star" cx="28%" cy="20%" r="82%"><stop stop-color="#fff"/><stop offset=".28" stop-color="#93eeff"/><stop offset=".7" stop-color="#3678fa"/><stop offset=".93" stop-color="#483bc0"/><stop offset="1" stop-color="#93baff"/></radialGradient>
<linearGradient id="arc"><stop stop-color="#3367ef"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#16c4ee"/></linearGradient>
</defs>
<ellipse cx="205" cy="120" rx="195" ry="120" fill="url(#mist)"/>''']
for _ in range(92):
    svg.append(f'<circle cx="{rng.randrange(22,382)}" cy="{rng.randrange(8,232)}" r="{rng.random()+.3:.2f}" fill="#548bdf"/>')
svg.append('<g transform="translate(200 120) rotate(-22)">')
for i in range(14):
    svg.append(f'<ellipse rx="{133+i*3}" ry="{34+i*2}" transform="rotate({i-7})" fill="none" stroke="url(#arc)" opacity=".52"/>')
svg.append('<circle r="78" fill="url(#star)"/>')
for i in range(9):
    svg.append(f'<path d="M-{133+i*3} 0 Q0 {76+i*4} {133+i*3} 0" fill="none" stroke="url(#arc)" opacity=".72"/>')
svg.append('''<circle cx="137" cy="-26" r="12" fill="url(#star)"/>
<path transform="rotate(22) translate(-30 -32)" fill="white" d="M0 -32Q3 -3 28 0Q3 3 0 32Q-3 3 -28 0Q-3 -3 0 -32"/>
</g></svg>''')
(Path(__file__).resolve().parents[1] / 'assets/astra.svg').write_text('\n'.join(svg) + '\n', encoding='utf8', newline='\n')
