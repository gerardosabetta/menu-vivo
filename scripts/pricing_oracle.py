# Reference implementation of docs/PRD.md §4 against the seed in docs/spec/seed.md.
# Prints per-ingredient and per-dish values. Use it to check reprice_all() output.
# Run: python3 scripts/pricing_oracle.py
import math
def clamp(x,a,b): return max(a,min(b,x))
P=dict(down_cold=40,down_star=5,up_cold=3,up_star=20)
ING={ # id: (name, unit, stock, days_to_expiry)
 'pollo':('Pollo','kg',8,1),'carne_picada':('Carne picada','kg',9,3),'bife':('Bife','kg',14,4),
 'ricota':('Ricota','kg',4.2,2),'muzzarella':('Muzzarella','kg',6,6),'provolone':('Provolone','kg',2,10),
 'chorizo':('Chorizo','u',40,5),'verdura':('Verdura de hoja','kg',9,1),'huevos':('Huevos','u',360,12),
 'pan':('Pan','u',34,2)}
D={ # id: (name, base, sales, {ing:qty})
 'milanesa':('Milanesa napolitana',14500,34,{'pollo':.25,'muzzarella':.08,'huevos':1}),
 'empanadas':('Empanadas de carne ×3',6900,28,{'carne_picada':.2,'huevos':1}),
 'bife_chorizo':('Bife de chorizo',21900,19,{'bife':.4}),
 'choripan':('Choripán',6200,22,{'chorizo':1,'pan':1}),
 'ravioles':('Ravioles de ricota',11800,9,{'ricota':.15,'huevos':1}),
 'provoleta':('Provoleta',8900,12,{'provolone':.2}),
 'tarta':('Tarta de verduras',9400,4,{'verdura':.3,'huevos':2}),
 'cesar':('Ensalada César',10200,6,{'verdura':.15,'pollo':.15,'pan':1}),
 'lomito':('Lomito completo',16800,14,{'bife':.2,'pan':1,'huevos':1,'muzzarella':.05}),
 'flan':('Flan casero',5200,7,{'huevos':3}),
}
ids=list(D); n=len(ids)
def prank(i):
  s=D[i][2]; return sum(1 for j in ids if D[j][2]<s)/(n-1)
ing={}
for k,(nm,u,stock,days) in ING.items():
  use=sum(max(D[d][2],1)*D[d][3][k] for d in ids if k in D[d][3])
  cover=stock/use if use else 99
  e=clamp((4-days)/4,0,1)
  w=clamp((cover-days)/cover,0,1) if (cover>days and days<=7) else 0
  ing[k]=dict(use=use,cover=cover,days=days,e=e,w=w,down=clamp(.5*e+.7*w,0,1),sc=clamp((1.5-cover)/1.5,0,1))
  print(f"{k:13} use={use:7.2f} cover={cover:5.2f} days={days} e={e:.2f} w={w:.2f} down_i={ing[k]['down']:.2f} sc={ing[k]['sc']:.2f}")
print()
rows=[]
for d in ids:
  nm,base,sales,rec=D[d]; p=prank(d)
  md=P['down_cold']+(P['down_star']-P['down_cold'])*p; mu=P['up_cold']+(P['up_star']-P['up_cold'])*p
  down=max(ing[k]['down'] for k in rec); hot=.5*clamp((p-.7)/.3,0,1)
  up=clamp(max(.8*ing[k]['sc'] for k in rec)+hot,0,1); s=clamp(up-down,-1,1)
  adj=s*md if s<0 else s*mu; raw=s*P['down_cold'] if s<0 else s*P['up_star']
  price=math.floor(base*(1+adj/100)/50+0.5)*50  # half-up, like Postgres round(numeric)
  rows.append((sales,nm,base,p,-md,mu,s,raw,adj,price))
for r in sorted(rows,reverse=True):
  print(f"| {r[1]} | {r[0]} | {r[2]} | {r[3]:.2f} | {r[4]:.1f} … +{r[5]:.1f} | {r[6]:+.2f} | {r[7]:+.1f} | {r[8]:+.1f} | {r[9]} |")
