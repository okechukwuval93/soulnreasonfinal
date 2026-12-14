#!/usr/bin/env python3
"""Local background removal for counsellor portraits: GrabCut seeded with a per-photo head/body prior.
Usage: python3 scripts/cutout.py <outdir>   (reads public/assets/team/*.jpg)"""
import sys, os, cv2, numpy as np
# per photo: head centre-x, face top, chin (fractions of W,H), head width (fraction of W)
P = {'abimbola-ibitoye':(.50,.09,.68,.60),'anthony-joshua-onyigwe':(.50,.07,.36,.31),'chiamaka-elijah':(.48,.12,.57,.42),
'dan-chijioke-osuji':(.50,.09,.30,.25),'efe-ejogbamu':(.46,.11,.39,.30),'emmanuel-imiete':(.51,.04,.27,.27),
'ngozi-ugorji':(.52,.07,.45,.45),'okechukwu-valentine':(.48,.09,.43,.32),'promise-madu':(.48,.05,.41,.30),'tamaramiebi-tarasele':(.51,.05,.45,.30)}
# extra sure-foreground boxes (x0,y0,x1,y1 fractions) where hair/white clothing is mistaken for background
X = {'abimbola-ibitoye':[(.30,.68,.70,1.0)],'chiamaka-elijah':[(.33,.15,.67,.60)],'efe-ejogbamu':[(.40,.10,.52,.30)]}
def cut(path, dst, prm, extra=()):
    im = cv2.imread(path); h, w = im.shape[:2]; S = 2
    big = cv2.resize(im, (w*S, h*S), interpolation=cv2.INTER_CUBIC); H, W = big.shape[:2]
    cx, ft, ch, hw = prm; cx = int(cx*W); ft = int(ft*H); ch = int(ch*H); hw = int(hw*W); hh = ch-ft
    m = np.full((H, W), cv2.GC_BGD, np.uint8)
    # loose probable zone: head ellipse + widening body
    cv2.fillPoly(m, [np.array([[cx-int(hw*1.1), ch], [cx+int(hw*1.1), ch], [min(W, cx+int(hw*2.6)), H], [max(0, cx-int(hw*2.6)), H]])], cv2.GC_PR_BGD)
    cv2.ellipse(m, (cx, ft+int(hh*.52)), (int(hw*.78), int(hh*.72)), 0, 0, 360, cv2.GC_PR_BGD, -1)
    cv2.fillPoly(m, [np.array([[cx-int(hw*.9), ch-int(hh*.05)], [cx+int(hw*.9), ch-int(hh*.05)], [min(W, cx+int(hw*2.2)), H], [max(0, cx-int(hw*2.2)), H]])], cv2.GC_PR_FGD)
    cv2.ellipse(m, (cx, ft+int(hh*.52)), (int(hw*.58), int(hh*.58)), 0, 0, 360, cv2.GC_PR_FGD, -1)
    cv2.ellipse(m, (cx, ft+int(hh*.55)), (int(hw*.32), int(hh*.38)), 0, 0, 360, cv2.GC_FGD, -1)
    cv2.fillPoly(m, [np.array([[cx-int(hw*.4), ch+int(hh*.35)], [cx+int(hw*.4), ch+int(hh*.35)], [cx+int(hw*.9), H], [cx-int(hw*.9), H]])], cv2.GC_FGD)
    for x0, y0, x1, y1 in extra: m[int(y0*H):int(y1*H), int(x0*W):int(x1*W)] = cv2.GC_FGD
    sm = cv2.resize(m, (W//2, H//2), interpolation=cv2.INTER_NEAREST); small = cv2.resize(big, (W//2, H//2))
    b = np.zeros((1, 65)); f = np.zeros((1, 65)); cv2.grabCut(small, sm, None, b, f, 8, cv2.GC_INIT_WITH_MASK)
    fg = np.where((sm == 1) | (sm == 3), 255, 0).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(fg)
    if n > 1: fg = np.where(lab == 1+np.argmax(st[1:, 4]), 255, 0).astype(np.uint8)
    inv = 255-fg; n, lab, st, _ = cv2.connectedComponentsWithStats(inv)
    for i in range(1, n):
        x, y, a, c, ar = st[i]
        if not (x == 0 or y == 0 or x+a >= fg.shape[1] or y+c >= fg.shape[0]): fg[lab == i] = 255
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)); fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, k); fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, k)
    a = cv2.resize(fg, (w, h), interpolation=cv2.INTER_CUBIC); a = cv2.GaussianBlur(a, (0, 0), 1.5)
    a = np.clip((a.astype(np.float32)-60)*(255/135), 0, 255).astype(np.uint8)
    cv2.imwrite(dst, np.dstack([im, a]))
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for k, v in P.items(): cut('public/assets/team/%s.jpg' % k, os.path.join(out, k+'.png'), v, X.get(k, ()))
