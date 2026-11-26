# make_cues.py -> src/cues.json  (SATU-SATUNYA sumber timing)
import json, subprocess

def dur(f):
    out = subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries',
        'format=duration', '-of', 'csv=p=0', f]).decode().strip()
    return float(out)

SEG_TEXT = [
    "In this town, nobody answers the phone after midnight.",
    "Every house has the same phone. It only rings once a year, always at 12:01 AM, always on the same night.",
    "Last year, my little brother answered it.",
    'A woman whispered: "Thank you. Now someone else has to listen."',
    "He hasn't slept since. He says the ringing never stopped for him. He hears it in the walls. In the floor. Getting closer.",
    "Tonight is that night. It's 11:59. My mom taped the receiver down. My dad cut the cord yesterday.",
    "The phone just rang. It's not plugged into anything.",
    "And my brother is smiling at it... like he finally gets to give it back. Would you pick it up?",
]
# jeda dramatis SETELAH tiap segmen (detik)
GAPS = [0.55, 0.40, 0.65, 0.55, 0.55, 0.75, 0.95]
HEAD = 0.20   # rule text muncul frame 0, VO mulai sedikit setelah
TAIL = 2.30   # end-card hold (musik tail) setelah VO terakhir

segs, t = [], HEAD
for i, txt in enumerate(SEG_TEXT):
    d = dur(f'vo/seg{i+1}.mp3')
    segs.append(dict(i=i, at=round(t, 3), dur=round(d, 3), file=f'seg{i+1}.mp3', text=txt))
    t += d + (GAPS[i] if i < len(GAPS) else 0)
TOTAL = round(t + TAIL, 3)

# subtitle: pecah teks segmen jadi chunk 3-6 kata, proporsional per kata
subs = []
for s in segs:
    words = s['text'].replace('"', '').split()
    chunks, cur = [], []
    for w in words:
        cur.append(w)
        if len(cur) >= 5 or (len(cur) >= 3 and w.endswith(('.', '?', '...'))):
            chunks.append(' '.join(cur)); cur = []
    if cur: chunks.append(' '.join(cur))
    total_words = sum(len(c.split()) for c in chunks)
    ct = s['at']
    for c in chunks:
        cd = s['dur'] * len(c.split()) / total_words
        subs.append(dict(start=round(ct, 3), end=round(ct + cd, 3), text=c))
        ct += cd

# shot per segmen (seg4 gabung shot seg3 = flashback pickup)
SHOT_OF = [0, 1, 2, 2, 3, 4, 5, 6]
shots = []
for s in segs:
    sh = SHOT_OF[s['i']]
    if shots and shots[-1]['shot'] == sh:
        shots[-1]['to'] = round(s['at'] + s['dur'], 3)
    else:
        shots.append(dict(shot=sh, **{'from': s['at'], 'to': round(s['at'] + s['dur'], 3)}))
shots[-1]['to'] = TOTAL

ev = dict(
    ring_flashback=segs[2]['at'],                    # dering thn lalu (pelan)
    ring_main=segs[6]['at'],                         # "The phone just rang"
    ring_main_end=round(segs[6]['at'] + 1.9, 3),
    ticks_from=segs[5]['at'], ticks_to=round(segs[5]['at'] + segs[5]['dur'], 3),
    sting=round(segs[7]['at'] + 2.1, 3),             # senyum adik
    question_at=round(segs[7]['at'] + segs[7]['dur'] - 1.55, 3),
)

sfx = [dict(t=0.0, type='impact', gain=0.55),
       dict(t=ev['ring_flashback'], type='ring', d=1.6, gain=0.30),
       dict(t=ev['ring_main'], type='ring', d=1.9, gain=0.85),
       dict(t=ev['ticks_from'], type='ticks', d=ev['ticks_to'] - ev['ticks_from'], step=1.0, gain=0.5),
       dict(t=ev['sting'], type='sting', gain=0.8),
       dict(t=ev['question_at'], type='bell', f=1318, gain=0.35)]
for sh in shots[1:]:
    sfx.append(dict(t=round(sh['from'] - 0.22, 3), type='whoosh', d=0.45, gain=0.35))

music = dict(bpm=60, bars=['Am', 'F', 'Dm', 'E', 'Am', 'F', 'Dm', 'E'],
             final=TOTAL - 0.4)

json.dump(dict(dur=TOTAL, fps=30, frames=round(TOTAL * 30), segs=segs,
               subtitles=subs, shots=shots, ev=ev, sfx=sfx, music=music),
          open('src/cues.json', 'w'), indent=1)
print('cues ok — dur', TOTAL, 's, frames', round(TOTAL * 30), ', segs', len(segs), ', subs', len(subs), ', shots', len(shots))
