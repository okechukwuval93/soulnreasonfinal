"""Choose the picture for each day of The Word by what the day is about (title, scripture text, pillars),
so the image on 'The Word of today' agrees with the passage. Deterministic; run at build time."""
import re
ART = [  # index -> (short name, keyword stems)
 ('seed and roots',   'seed sow sower root grow growth harvest plant germinat mustard bud becoming beginning small increase patient wait die born renew spring'),
 ('open door',        'door gate enter entrance opportunit knock open kingdom heaven threshold access welcome way new begin'),
 ('lantern on a path','lamp path guide guidance lead direction walk steps journey counsel darkness night shine purpose calling light follow'),
 ('scales of justice','justice judg righteous just weigh balance equity law truth wicked oppress fair accountab integrity measure honest'),
 ('dove over the sea','spirit dove peace covenant rainbow hope comfort sea water rest still calm flood promise gentle wings freedom quiet'),
 ('fire',             'fire flame refin purif burn trial tempt furnace holy holiness pentecost zeal suffer test consume cleans sanctif passion tribulation'),
 ('light from a book','word scripture book read command testimony teach instruct revelation written bible precept statute truth speak'),
 ('tree of knowledge','wisdom knowledge understanding learn science discern wise insight study reason think knowledge fool folly'),
 ('the hand of God',  'hand grace reach saved salvation redeem mercy creat made form potter hold uphold sovereign almighty power deliver rescue lift chosen father god lord'),
 ('the mind',         'mind think thought renew emotion anxi fear worry heart memory habit perceiv imagination decision will desire depress trouble stress sound care'),
 ('the soul',         'soul spirit image identity person self name beloved child son crown glory worth inner being human dignity created wonderful'),
 ('tree of life',     'tree life live vine branch abide fruit flourish river eternal everlasting eden garden leaf abundant living bear'),
 ('hands that help',  'together brother neighbo love help burden bear fellowship church body communit friend companion another encourage serve unity two assembl strength charity family marriage'),
]
PILLAR = {
 'Philosophy of Life': {2: 1.0, 0: .6, 7: .6, 1: .4},
 'Human Psychology':   {9: 1.6, 10: 1.0},
 'Morality':           {3: 1.6, 12: .6},
 'Metaphysics':        {1: 1.0, 4: .6, 8: .6, 10: .4},
 'Spirituality':       {5: 1.0, 4: 1.0, 10: .6, 11: .4},
 'Biblical Integration': {6: 1.2, 8: .6, 11: .4},
}
def _words(s): return re.findall(r"[a-z']+", s.lower())
def _hit(stem, words): return sum(1 for w in words if w.startswith(stem))
def assign(items):
    out = {}; recent = []; month_use = {}
    stems = [a[1].split() for a in ART]
    for it in items:
        tw, vw = _words(it.get('t', '')), _words(it.get('q', ''))
        sc = []
        for i, st in enumerate(stems):
            s = 0.0
            for k in st:
                s += 3.0 * min(1, _hit(k, tw)) + 1.2 * min(2, _hit(k, vw))
            pls = it.get('pl') or []
            for pi, p in enumerate(pls):
                s += PILLAR.get(p, {}).get(i, 0) * (1.6 if pi == 0 else 1.0)
            sc.append(s)
        mk = (it.get('y'), it['d'][5:7])
        for i in range(len(ART)):
            sc[i] -= 0.5 * month_use.get((mk, i), 0)
            if i in recent[-5:]: sc[i] -= 100 if i == (recent[-1] if recent else -1) else 3.0
        best = max(range(len(ART)), key=lambda i: (sc[i], -((it['n'] + i) % 13)))
        out[it['n']] = best; recent.append(best); month_use[(mk, best)] = month_use.get((mk, best), 0) + 1
    return out
