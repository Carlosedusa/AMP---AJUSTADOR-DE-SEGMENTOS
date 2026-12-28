"use strict";
/* global THREE */
// Máquina em 3D trazida do projeto "Controle de Desgaste dos Segmentos", adaptada para mostrar
// a condição de cada cilindro de ajuste. Usa three.js (three.js, licença MIT), sem internet.
const Maquina3D=(()=>{
// ---------- Máquina em 3D animada (curva até o Segmento 6, horizontal a partir do 7) ----------
// Renderização WebGL com three.js (embutido no próprio arquivo, funciona offline). Cada equipamento é
// montado peça por peça a partir das imagens e desenhos do fabricante; a cor da pintura mostra a condição.
const CSS_COR={fora:"#ff4d5e",ok:"#22c55e",vazio:"#9fb6cf"};
const PINTURA={ok:[0x137a3a,0x0d5a2a],fora:[0x9e1b27,0x76131c],vazio:[0x66809c,0x4a5f76]};
// O equipamento isolado é visto da entrada para a saída: o lado esquerdo no sentido de lingotamento fica à esquerda da tela.
const VISTAS={inicial:[-28,33],equip:[62,32],lateral:[0,0],frontal:[90,0],superior:[75,62]};
const G={LB:150,R:330,W:58};
G.L=G.R*Math.PI/2/6;
const FIM=G.LB+16*G.L+25,PLACA=150,SAI=PLACA+45,VEL=32,CICLO=PLACA/VEL; // unidades do desenho e segundos
let cam={yaw:VISTAS.inicial[0],pitch:VISTAS.inicial[1]},arrastou=false,arrasto=null;
let animando=!matchMedia("(prefers-reduced-motion: reduce)").matches,tempo=0,anterior=null,quadroId=0,lentos=0;
let maq=null,reto=""; // reto: "" = máquina em curva; "h"/"v" = um equipamento isolado, na horizontal ou vertical
// ponto e normal externa (para o lado da estrutura inferior) a uma distância t ao longo do veio
function at(t){
  const{LB,R}=G;
  if(reto==="h")return [t,0,0,-1];
  if(reto==="v")return [0,LB-t,-1,0];
  if(t<=LB)return [0,R+LB-t,-1,0];
  const a=(t-LB)/R;
  if(a<=Math.PI/2)return [R-R*Math.cos(a),R-R*Math.sin(a),-Math.cos(a),-Math.sin(a)];
  return [R+t-LB-R*Math.PI/2,0,0,-1];
}
const P=(t,d,z)=>{const[x,y,nx,ny]=at(t);return [x+nx*d,y+ny*d,z]};
// posição de um equipamento rígido centrado em t: x local = sentido do veio, y local = lado da estrutura superior
function assento(t){const[x,y,nx,ny]=at(t);return new THREE.Matrix4().makeBasis(new THREE.Vector3(ny,-nx,0),new THREE.Vector3(-nx,-ny,0),new THREE.Vector3(0,0,1)).setPosition(x,y,0)}

const CILINDROS=["1 · entrada","2 · entrada","3 · saída","4 · saída"];
// centro de cada cilindro no molde (x = sentido do veio, z = largura; z negativo é o lado esquerdo de quem olha no sentido de lingotamento)
const centroCil=(bender,k)=>({x:(k<2?1:-1)*(bender?G.LB/2-31:G.L/2-16.5),z:(k%2?1:-1)*(G.W+(bender?27:17))});

// ---- peças ----
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
function oficina(){
  const baldes=new Map();let quem="";
  const poe=(mat,g)=>{const k=quem+"|"+mat;if(!baldes.has(k))baldes.set(k,[]);baldes.get(k).push(g.index?g.toNonIndexed():g)};
  const o={
    parte(q){quem=q},
    caixa(mat,x,y,z,sx,sy,sz,r=.8){const g=new THREE.RoundedBoxGeometry(sx,sy,sz,2,Math.min(r,sx/2.1,sy/2.1,sz/2.1));g.translate(x,y,z);poe(mat,g)},
    cil(mat,a,b,r,lados=24,r2=r){const d=V(...b).sub(V(...a)),g=new THREE.CylinderGeometry(r2,r,d.length(),lados);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0,1,0),d.clone().normalize()));g.translate((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);poe(mat,g)},
    domo(mat,x,y,z,r,h){const g=new THREE.SphereGeometry(r,24,8,0,Math.PI*2,0,Math.PI/2);g.scale(1,h/r,1);g.translate(x,y,z);poe(mat,g)},
    anel(mat,x,y,z,r,t,eixo="y"){const g=new THREE.TorusGeometry(r,t,8,24);if(eixo==="y")g.rotateX(Math.PI/2);if(eixo==="x")g.rotateY(Math.PI/2);g.translate(x,y,z);poe(mat,g)},
    parafusos(mat,x,y,z,r,n,eixo="y",tam=1){for(let k=0;k<n;k++){const q=(k+.5)*2*Math.PI/n,c=r*Math.cos(q),s=r*Math.sin(q);
      const p=eixo==="y"?[x+c,y,z+s]:eixo==="x"?[x,y+c,z+s]:[x+c,y+s,z],f=p.slice(),i="xyz".indexOf(eixo);f[i]+=tam*1.6;o.cil(mat,p,f,tam,6)}},
    // tubo com curvas arredondadas passando pelos pontos
    tubo(mat,pts,r,raio=r*3.2,colares=false){
      const c=new THREE.CurvePath(),v=pts.map(p=>V(...p));let ini=v[0];
      for(let i=1;i<v.length-1;i++){const a=v[i].clone().sub(v[i-1]),b=v[i+1].clone().sub(v[i]),q=Math.min(raio,a.length()/2,b.length()/2);
        const p=v[i].clone().addScaledVector(a.normalize(),-q),s=v[i].clone().addScaledVector(b.normalize(),q);
        if(ini.distanceTo(p)>.01)c.add(new THREE.LineCurve3(ini,p));c.add(new THREE.QuadraticBezierCurve3(p,v[i],s));ini=s}
      c.add(new THREE.LineCurve3(ini,v[v.length-1]));
      poe(mat,new THREE.TubeGeometry(c,Math.max(12,v.length*9),r,r>2?12:6,false));
      if(colares)for(const[a,b]of[[v[0],v[1]],[v[v.length-1],v[v.length-2]]]){const d=b.clone().sub(a).normalize();o.cil(mat,a.toArray(),a.clone().addScaledVector(d,3).toArray(),r*1.55,16)}
    },
    // perfil desenhado no plano da face de topo (largura z, altura y) e extrudado no sentido do veio
    perfil(mat,pontos,x0,x1,chanfro=1.2){const s=new THREE.Shape();pontos.forEach(([z,y],i)=>i?s.lineTo(z,y):s.moveTo(z,y));
      const g=new THREE.ExtrudeGeometry(s,{depth:x1-x0-2*chanfro,bevelEnabled:true,bevelThickness:chanfro,bevelSize:chanfro,bevelOffset:-chanfro,bevelSegments:2});
      g.rotateY(Math.PI/2);g.scale(1,1,-1); // z do desenho -> largura
      inverte(g);g.translate(x0+chanfro,0,0);g.computeVertexNormals();poe(mat,g)},
    // moldura retangular vazada, com cantos chanfrados (plataforma)
    moldura(mat,hx,hz,borda,y,esp){
      const oito=(a,b,c,C)=>{const p=[[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]];p.forEach(([x,z],i)=>i?C.lineTo(x,z):C.moveTo(x,z));C.closePath();return C};
      const s=oito(hx,hz,9,new THREE.Shape());s.holes.push(oito(hx-borda*.55,hz-borda,6,new THREE.Path()));
      const g=new THREE.ExtrudeGeometry(s,{depth:esp,bevelEnabled:true,bevelThickness:.6,bevelSize:.6,bevelSegments:1});
      g.rotateX(Math.PI/2);g.translate(0,y,0);poe(mat,g)},
    fecha(){
      return [...baldes].map(([k,gs])=>{const[quem,mat]=k.split("|"),geo=THREE.mergeGeometries(gs);gs.forEach(g=>g.dispose());geo.computeBoundingBox();
        return {quem,mat,geo,arestas:mat==="cor"||mat==="cor2"||mat==="escuro"?new THREE.EdgesGeometry(geo,35):null}})}
  };
  return o;
}
// espelhar uma geometria inverte a face dos triângulos: troca dois vértices de cada um
function inverte(g){for(const n of["position","normal","uv"]){const a=g.attributes[n];if(!a)continue;const s=a.itemSize,v=a.array;
  for(let i=0;i<a.count;i+=3)for(let k=0;k<s;k++){const p=(i+1)*s+k,q=(i+2)*s+k,t=v[p];v[p]=v[q];v[q]=t}}}

// ---- Segmento: 4 cilindros no topo, plataforma, tubulações grossas, estrutura inferior e superior ----
const moldes={};
function moldeSegmento(){
  if(moldes.s)return moldes.s;
  const o=oficina(),W=G.W,hx=G.L/2-3.5;
  o.parte("estrutura superior (inner frame)");
  o.perfil("cor",[[-W-7,23],[W+7,23],[W+7,39],[W*.68,62],[-W*.68,62],[-W-7,39]],-hx+7,hx-7,2);
  for(const x of[-hx+4,hx-4]){o.caixa("cor",x,27,0,8,11,2*W+16,1.2);for(let z=-W;z<=W;z+=14.5)o.cil("metal",[x+Math.sign(x)*4,27,z],[x+Math.sign(x)*5.4,27,z],1.3,6)}
  for(const z of[-W*.68,-W*.23,W*.23,W*.68])o.caixa("cor2",0,62.6,z,2*hx-18,2,3.4,.6);
  for(const s of[-1,1]){ // detalhes das faces de topo: nervuras, parafusos e placa
    const x=s*(hx-6.4);
    for(const z of[-W*.62,W*.62])o.caixa("cor2",x,37,z,2.4,26,5,.7);
    for(let z=-W+2;z<=W;z+=11.6)o.cil("metal",[x,26,z],[x+s*1.4,26,z],1,6);
  }
  // bancada de válvulas e tubulação fina no topo
  o.parte("linhas hidráulicas");
  for(const[x,z]of[[-17,-30],[-17,30],[17,-30],[17,30]]){o.caixa("escuro",x,66,z,8,6,11,.8);for(const d of[-3.4,0,3.4])o.cil("metal",[x,69,z+d],[x,72,z+d],1.1,8)}
  for(const[k,z]of[[0,-20],[1,-14],[2,14],[3,20]]){const h=73+(k%2)*3;
    o.tubo("metal",[[-17,69,z*1.5],[-17,h,z],[17,h,z],[17,69,z*1.5]],.9,3);
    o.tubo("metal",[[k<2?-12:12,65,z],[k<2?-24:24,67,z*1.9],[k<2?-28:28,65,Math.sign(z)*(W+6)]],.8,3)}
  for(const z of[-30,-24,24,30]){const x=-(hx-6);o.tubo("cobre",[[-17,68,z],[x-1,64,z],[x-1,40,z*1.12],[x-2.5,30,z*1.12],[x-2.5,17,z*1.12]],.65,2.5)}
  o.parte("cilindro do rolo acionado");
  o.cil("cor2",[0,62,0],[0,67,0],13);o.parafusos("metal",0,67,0,11,10);o.cil("cor",[0,67,0],[0,85,0],9.5);o.anel("cor2",0,77,0,9.6,.9);
  o.cil("cor2",[0,85,0],[0,88,0],10.5);o.domo("cor",0,88,0,9.5,3.5);o.caixa("escuro",0,92,0,5,3,7);o.cil("metal",[0,92,3],[0,96,3],1.2,8);
  for(const[k,nome]of CILINDROS.entries()){
    const sx=k<2?1:-1,sz=k%2?1:-1,x=sx*(hx-13),z=sz*(W+17);
    o.parte("cilindro de fixação "+nome);
    o.caixa("cor",x,37,z-sz*3,23,17,23,2);o.caixa("cor2",x,45.5,z,25,3,25,1);o.parafusos("metal",x,47,z,13,8,"y",1.1);
    o.cil("cor2",[x,47,z],[x,50,z],14);o.cil("cor",[x,50,z],[x,78,z],12.6,28);o.anel("cor2",x,56,z,12.8,.9);o.anel("cor2",x,72,z,12.8,.9);
    o.cil("cor2",[x,78,z],[x,82,z],14,28);o.parafusos("metal",x,82,z,11.4,8,"y",.9);o.domo("cor",x,82,z,10,4.6);
    o.cil("metal",[x,85,z],[x,91,z],2.6,14);o.caixa("escuro",x,88,z,7,4,6);
    o.tubo("metal",[[x-5,81,z],[x-5,93,z],[x+5,93,z],[x+5,81,z]],.8,4); // alça de içamento
    o.caixa("escuro",x-sx*9,62,z-sz*7,5,10,6);
    o.parte("coluna de fixação "+nome);
    o.cil("metal",[x,-32,z],[x,37,z],3.6,16);
    o.caixa("cor",x,-30,z-sz*3,21,16,22,2);o.cil("cor2",[x,-38,z],[x,-52,z],7.5);o.cil("cor2",[x,-52,z],[x,-55,z],8.6);o.parafusos("metal",x,-22,z,7,6,"y",1.1);
    o.parte("tubulação hidráulica");
    const fora=sz*(W+32);
    o.tubo("tubo",[[x,89,z],[x,103,z],[x,103,fora],[x,-44,fora],[x,-44,z+sz*3]],3.1,11,true);
    for(const y of[76,50,6,-20]){o.anel("escuro",x,y,fora,3.2,.9);}
    o.tubo("tubo",[[x-sx*7,66,z],[x-sx*7,70,fora-sz*7],[x-sx*7,-30,fora-sz*7],[x-sx*7,-40,z]],1,4);
  }
  o.parte("plataforma");
  o.moldura("escuro",hx+3.5,W+41,10,35,5.5);
  o.parte("munhões de apoio");
  for(const sz of[-1,1])for(const y of[38,-40]){o.cil("cor",[0,y,sz*(W+5)],[0,y,sz*(W+12)],10);o.cil("cor2",[0,y,sz*(W+12)],[0,y,sz*(W+22)],6.5);o.cil("metal",[0,y,sz*(W+22)],[0,y,sz*(W+23.5)],3,12);o.parafusos("metal",0,y,sz*(W+12),8,7,"z",.9)}
  o.parte("estrutura inferior (outer frame)");
  o.perfil("cor",[[-W-7,-23],[-W-7,-39],[-W*.62,-64],[W*.62,-64],[W+7,-39],[W+7,-23]].reverse(),-hx+7,hx-7,2);
  for(const x of[-hx+4,hx-4]){o.caixa("cor",x,-27,0,8,11,2*W+14,1.2);for(let z=-W;z<=W;z+=14.5)o.cil("metal",[x+Math.sign(x)*4,-27,z],[x+Math.sign(x)*5.4,-27,z],1.3,6)}
  for(const s of[-1,1])for(const z of[-W*.5,0,W*.5])o.caixa("cor2",s*(hx-6.4),-39,z,2.4,22,5,.7);
  for(const sz of[-1,1]){o.caixa("cor2",0,-33,sz*(W+9),2*hx-22,5,4);o.parte("tubulação de refrigeração");
    for(const[y,d]of[[-41,11],[-47,7]])o.tubo("tubo",[[-hx+14,y+14,sz*(W+d)],[-hx+18,y,sz*(W+d)],[hx-18,y,sz*(W+d)],[hx-14,y+14,sz*(W+d)]],1.5,5);
    o.parte("estrutura inferior (outer frame)")}
  return moldes.s=o.fecha();
}
// ---- Bender: estrutura nervurada, 4 cilindros para cima (mesmo lado dos segmentos), gaiola, mangueiras e blocos ----
function moldeBender(){
  if(moldes.b)return moldes.b;
  const o=oficina(),W=G.W,hx=G.LB/2-3;
  for(const[s,nome]of[[1,"estrutura interna (inner frame)"],[-1,"estrutura externa (outer frame)"]]){
    o.parte(nome);
    for(const z of[-1,1]){
      o.caixa("cor",0,s*30,z*(W+10),2*hx,18,9,1.6);
      for(let x=-hx+9;x<hx;x+=13){o.cil("metal",[x,s*30,z*(W+14.5)],[x,s*30,z*(W+16)],1.4,6);o.caixa("cor2",x+6.5,s*36,z*(W+11.5),2,9,8,.4)}
      for(const x of[-hx+10,-21,21,hx-10]){o.caixa("cor2",x,s*27,z*(W+15),11,14,2,.6);o.parafusos("metal",x,s*27,z*(W+16),4,4,"z",.8*z)}
      // ressaltos redondos com pino, como nas laterais do desenho
      for(const x of[-hx+36,hx-36]){o.cil("cor",[x,s*29,z*(W+14)],[x,s*29,z*(W+20)],7);o.parafusos("metal",x,s*29,z*(W+20),5.2,6,"z",.7*z);o.cil("metal",[x,s*29,z*(W+20)],[x,s*29,z*(W+23)],2.6,12)}
    }
    for(let k=0;k<6;k++){const x=-hx+6+(2*hx-12)*k/5;o.caixa("cor",x,s*31,0,9,13,2*W+14,1.4);
      for(const z of[-W*.82,-W*.5,W*.5,W*.82])o.parafusos("metal",x,s*37.5,z,2.8,4,"y",.8*s)}
    for(const x of[-hx+3,hx-3]){o.cil("tubo",[x,s*40,-W-18],[x,s*40,W+18],5.4);
      for(const z of[-W*.7,-W*.23,W*.23,W*.7])o.anel("escuro",x,s*40,z,5.6,1,"z");
      for(const z of[-1,1])o.cil("cor2",[x,s*40,z*(W+12)],[x,s*40,z*(W+17)],7.4)}
    for(const x of[-hx+22,0,hx-22])o.cil("tubo",[x,s*40,-W-12],[x,s*40,W+12],2.6,14);
    // grades de resfriamento (trilhos, travessas e bicos)
    for(const z of[-.66,-.34,.34,.66]){o.caixa("escuro",0,s*46,z*W,2*hx-4,3,3.6,.7);
      for(let x=-hx+8;x<hx-4;x+=11){o.caixa("metal",x,s*43.5,z*W,4,4,6.5,.6);o.cil("metal",[x,s*46,z*W],[x,s*49,z*W],1,6)}}
    for(const x of[-hx*.82,-hx*.5,hx*.5,hx*.82])o.caixa("escuro",x,s*47.5,0,3.4,3,1.5*W,.7);
  }
  o.parte("blocos distribuidores");
  for(const z of[-25,25]){o.caixa("cor2",6,52,z,15,10,36,1.4);o.caixa("cor",6,58,z,9,3,40,.8);
    for(let d=-13;d<=13;d+=6.5){o.cil("metal",[-1.5,54,z+d],[-6,54,z+d],1.8,10);o.cil("escuro",[13.5,54,z+d],[16.5,54,z+d],2,10);o.cil("metal",[6,59,z+d],[6,63,z+d],1.5,8)}
    o.tubo("tubo",[[14,54,z-13],[24,60,z-13],[24,60,z+13],[14,54,z+13]],2,4,true);
    o.tubo("tubo",[[-6,50,z-10],[-15,54,z-10],[-15,54,z+10],[-6,50,z+10]],1.7,4,true)}
  o.parte("mangueiras");
  for(const[z,x,d]of[[-.45,-52,62],[-.2,-60,68],[.2,44,68],[.45,56,62]]){
    o.tubo("mangueira",[[x,47,z*W],[x*.85,d,z*W*1.1],[x*.4,d+5,z*W*.6],[10,64,z*W*.8],[6,60,z*W]],2.5,14,true);
    for(const[u,v]of[[x,48],[6,61]])o.cil("metal",[u,v,z*W],[u,v+4,z*W],3.4,8)}
  for(const z of[-12,-4,4])o.tubo("mangueira",[[-hx-1,30,z*3],[-hx-14,34,z*3],[-hx-14,52,z*2.4],[-hx+4,68,z*2.4],[-hx+18,62,z*2.4],[-hx+22,47,z*2]],1.3,9,true);
  for(const[k,nome]of CILINDROS.entries()){
    const x=(k<2?1:-1)*(hx-28),sz=k%2?1:-1,z=sz*(W+27);
    o.parte("cilindro de fixação "+nome);
    o.caixa("cor",x,37,sz*(W+22),23,15,21,2);o.caixa("cor2",x,45.5,z,27,3,27,1);o.parafusos("metal",x,47,z,14,8,"y",1.1);
    o.cil("cor2",[x,47,z],[x,51,z],14.5);o.cil("cor",[x,51,z],[x,80,z],13,28);o.anel("cor2",x,57,z,13.2,.9);o.anel("cor2",x,74,z,13.2,.9);
    o.cil("cor2",[x,80,z],[x,85,z],14.5,28);o.parafusos("metal",x,85,z,11.8,8,"y",.9);o.domo("cor",x,85,z,10.4,4.6);
    o.cil("metal",[x,88,z],[x,95,z],2.8,14);o.caixa("escuro",x,92,z,7,4,7);o.caixa("escuro",x-9,64,z-sz*9,6,11,6);
    o.parte("coluna de fixação "+nome);
    o.cil("metal",[x,-32,z],[x,37,z],3.8,16);o.caixa("cor",x,-27,sz*(W+22),21,15,21,2);o.cil("cor2",[x,-34,z],[x,-46,z],8);o.parafusos("metal",x,-19,z,7,6,"y",1.1);
    o.parte("tubulação hidráulica");
    o.tubo("tubo",[[x,93,z],[x,104,z],[x,104,sz*(W+46)],[x,4,sz*(W+46)],[x,-40,z+sz*3]],2.6,10,true);
    for(const y of[82,52,18])o.anel("escuro",x,y,sz*(W+46),2.7,.8);
    o.tubo("metal",[[x+7,66,z],[x+15,66,z],[x+15,34,sz*(W+18)],[x+8,18,sz*(W+17)]],1,4);
  }
  o.parte("gaiola de proteção");
  for(const sz of[-1,1]){const z=sz*(W+49);
    for(const x of[-hx+12,-hx+52,hx-52,hx-12])o.caixa("escuro",x,62,z,3,70,3,.5);
    for(const y of[30,62,96]){o.caixa("escuro",0,y,z,2*hx-21,3,3,.5);for(const x of[-hx+12,hx-12])o.caixa("escuro",x,y,z-sz*17,3,3,34,.5)}}
  o.parte("olhais de içamento");
  for(const z of[-W*.7,W*.7]){o.tubo("metal",[[hx-2,38,z-7],[hx+13,38,z-7],[hx+13,38,z+7],[hx-2,38,z+7]],2.6,7);o.caixa("cor2",hx-2,37,z,7,9,22,1.5)}
  for(const z of[-1,1])for(const x of[-hx+2,hx-2]){o.caixa("cor",x,18,z*(W+10),5,30,12,1);o.anel("metal",x+Math.sign(x)*2.6,12,z*(W+10),3,1,"x")}
  o.parte("munhões de apoio");
  for(const sz of[-1,1])for(const x of[-hx+12,hx-12]){o.cil("cor",[x,0,sz*(W+8)],[x,0,sz*(W+19)],8);o.cil("metal",[x,0,sz*(W+19)],[x,0,sz*(W+24)],4,14);o.parafusos("metal",x,0,sz*(W+19),6,6,"z",.9*sz)}
  return moldes.b=o.fecha();
}

// junta as peças de um molde por material
function inteiro(nome,pecas){
  return moldes["i"+nome]||=Object.values(pecas.reduce((o,p)=>((o[p.mat]||=[]).push(p),o),{})).map(ps=>{
    const geo=THREE.mergeGeometries(ps.map(p=>p.geo)),mat=ps[0].mat;geo.computeBoundingBox();
    return {quem:"",mat,geo,arestas:ps[0].arestas?new THREE.EdgesGeometry(geo,35):null}});
}

// ---- cena ----
let tres=null;
function textura(w,h,pinta){const c=document.createElement("canvas");c.width=w;c.height=h;pinta(c.getContext("2d"));const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;return t}
function motor(){
  if(tres!==null)return tres;
  try{
    // Versão para Windows 7 (Electron 22): sem placa de vídeo compatível, o 3D calculado pelo processador trava a tela; usa o desenho simples.
    const r=new THREE.WebGLRenderer({antialias:true,alpha:true,failIfMajorPerformanceCaveat:/Electron\/22\./.test(navigator.userAgent)});
    r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1;r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFShadowMap;r.shadowMap.autoUpdate=false;
    const std=(color,metalness,roughness,extra)=>new THREE.MeshStandardMaterial({color,metalness,roughness,...extra});
    const env=new THREE.PMREMGenerator(r).fromScene(new THREE.RoomEnvironment(),.04).texture;
    // aço polido: riscos finos e uma faixa discreta que deixa a rotação visível
    const aco=textura(128,32,g=>{g.fillStyle="#d9dee4";g.fillRect(0,0,128,32);for(let y=0;y<32;y++){g.fillStyle=`rgba(${y*97%2?255:60},${y*97%2?255:66},${y*97%2?255:74},${.05+y*37%11/90})`;g.fillRect(0,y,128,1)}g.fillStyle="#8d97a3";g.fillRect(0,0,13,32);g.fillStyle="#f4f7fa";g.fillRect(13,0,5,32)});
    const faixas=textura(64,4,g=>{g.fillStyle="#fff";g.fillRect(0,0,64,4);g.fillStyle="#c6c6c6";g.fillRect(0,0,32,4)});
    const mats={metal:std(0xb9c2cc,.85,.34),tubo:std(0x9aa3ad,.75,.36),escuro:std(0x2b3139,.55,.55),mangueira:std(0x15181c,.1,.6),cobre:std(0xc47a3d,.8,.35),placa:std(0xd8dde2,.2,.5),laranja:std(0xf26522,.2,.5),
      rolo:std(0xffffff,.92,.27,{map:aco})};
    for(const[k,[a,b]]of Object.entries(PINTURA)){mats["cor"+k]=std(a,.2,.56);mats["cor2"+k]=std(b,.25,.58)}
    const placa=new THREE.MeshBasicMaterial({map:faixas,vertexColors:true,toneMapped:false}),placa2=placa.clone();placa2.transparent=true;
    const linha=new THREE.LineBasicMaterial({color:0x05080d,transparent:true,opacity:.38});
    const rolo=new THREE.CylinderGeometry(1,1,1,22);rolo.rotateX(Math.PI/2);
    tres={r,env,mats,faixas,placa,placa2,linha,rolo,cena:null};
  }catch(e){console.warn("WebGL indisponível",e);tres=false}
  return tres;
}
// barra incandescente seguindo o veio, do ponto ini ao fim
function barra(ini,fim,mat){
  const W=G.W*.62,pos=[],cor=[],uv=[],n=Math.max(2,Math.ceil((fim-ini)/8)),c=new THREE.Color();
  const tom=t=>{const q=Math.min(1,Math.max(0,t/FIM)),v=q<.3?[255,205-q*230,90-q*190]:[245-(q-.3)*90,136-(q-.3)*130,33-(q-.3)*20];return c.setRGB(v[0]/255,v[1]/255,v[2]/255,THREE.SRGBColorSpace).toArray()};
  const secao=t=>[P(t,-5.4,-W),P(t,-5.4,W),P(t,5.4,W),P(t,5.4,-W)];
  const quad=(a,b,c1,d,ts,sombra)=>{for(const[p,t]of[[a,ts[0]],[b,ts[1]],[c1,ts[2]],[a,ts[0]],[c1,ts[2]],[d,ts[3]]]){pos.push(...p);cor.push(...tom(t).map(v=>v*sombra));uv.push(t/52,0)}};
  for(let k=0;k<n;k++){const t0=ini+(fim-ini)*k/n,t1=ini+(fim-ini)*(k+1)/n,a=secao(t0),b=secao(t1);
    [1,.6,.5,.75].forEach((s,f)=>quad(a[f],b[f],b[(f+1)%4],a[(f+1)%4],[t0,t1,t1,t0],s))}
  for(const t of[ini,fim]){const s=secao(t);quad(s[0],s[1],s[2],s[3],[t,t,t,t],.85)}
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));g.setAttribute("color",new THREE.Float32BufferAttribute(cor,3));g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  const m=new THREE.Mesh(g,mat);mat.side=THREE.DoubleSide;return m;
}
function cena(data,unico){
  const{LB,L,W}=G,itens=[],rolos=[],trechos=[];
  let t=0;
  data.forEach((d,i)=>{
    if(unico!=null&&i!==unico)return;
    const len=i?L:LB,m=t+len/2;t+=len;
    itens.push({i,d,m,molde:i?"s":"b"});
    const n=d.rolls.length,a=-len/2+4,vao=(len-8)/n;
    d.rolls.forEach((x,k)=>{
      const u=-(a+vao*(k+.5)),ac=i>0&&k===3,r=Math.min(ac?7.8:6.4,vao*(ac?.64:.5));
      const info={eq:i,tip:x.tip+(ac?"\nRolo acionado":"")};
      for(const lado of[1,-1]){
        // 3 rolos por eixo, com mancais intermediários desencontrados entre o rolo de cima e o de baixo (desenhos do fabricante, vista Frontal)
        const meio=(i?(lado>0?[-.26,.38]:[-.38,.26]):(lado>0?[-.37,.25]:[-.26,.35])).map(k=>k*W);
        const partes=[[-W,meio[0]-3],[meio[0]+3,meio[1]-3],[meio[1]+3,W]];
        for(const[z0,z1]of partes)rolos.push({item:itens.length-1,u,v:lado*13.5,z:(z0+z1)/2,len:z1-z0,r,lado,info});
        // mancais nas pontas e dois intermediários
        const mz=[-W-3.5,...meio,W+3.5];
        trechos.push({item:itens.length-1,u,lado,r,mz,lu:Math.min(r*1.8,vao*.92),info,ponta:W+7});
      }
    });
  });
  return {unico,itens,rolos,trechos};
}
// placa de identificação do segmento: símbolo da ArcelorMittal (parte de cima do logo do cabeçalho) e o número
function placaSeg(i){
  const guarda=tres.placas||=[];if(guarda[i])return guarda[i];
  const cv=document.createElement("canvas");cv.width=460;cv.height=240;
  const g=cv.getContext("2d"),tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
  const logo=document.querySelector("img.logo");
  const pinta=()=>{
    g.fillStyle="#fff";g.fillRect(0,0,460,240);g.strokeStyle="#1b222c";g.lineWidth=14;g.strokeRect(7,7,446,226);
    if(logo?.naturalWidth)g.drawImage(logo,0,0,logo.naturalWidth,logo.naturalHeight*.61,24,68,246,246*logo.naturalHeight*.61/logo.naturalWidth);
    g.fillStyle="#0b1424";g.textAlign="center";g.textBaseline="middle";g.font='700 164px "Exo 2",system-ui,sans-serif';g.fillText(i,362,128,160);tex.needsUpdate=true};
  pinta();
  if(logo&&!logo.complete)logo.addEventListener("load",pinta,{once:true});
  document.fonts?.load('700 164px "Exo 2"').then(pinta).then(()=>maq&&redesenha());
  return guarda[i]=new THREE.MeshBasicMaterial({map:tex,toneMapped:false});
}
function monta(){
  const t=motor();if(!t||maq.pronta)return;
  if(t.cena){t.cena.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.userData.proprio)o.geometry.dispose()});t.sol.shadow.map?.dispose();t.sol.shadow.map=null}
  const cena=new THREE.Scene();cena.environment=t.env;cena.environmentIntensity=.55;t.cena=cena;
  const alvos=[],caixa=[],solido=(m,sombra=true)=>{m.castShadow=m.receiveShadow=sombra;cena.add(m);return m};
  const matriz=maq.itens.map(it=>assento(it.m));
  const tip=(it,quem)=>({eq:it.i,tip:`${quem?quem[0].toUpperCase()+quem.slice(1)+"\n":""}${it.d.tip}${maq.unico==null?"\nClique para abrir":""}`});
  // Máquina inteira: cada equipamento na cor da sua condição. Um equipamento só: estrutura neutra
  // e cada cilindro na cor da própria condição, para mostrar onde ajustar.
  const cor=(it,quem)=>{if(maq.unico==null)return it.d.lv;const n=/^cilindro de fixação (\d)/.exec(quem);return n?it.d.cilindros[n[1]-1].lv:"vazio"};
  maq.itens.forEach((it,k)=>{
    let pecas=it.molde==="s"?moldeSegmento():moldeBender();
    if(maq.unico==null)pecas=inteiro(it.molde,pecas); // na máquina inteira a dica é por equipamento, sem separar as peças
    for(const p of pecas){
      const m=new THREE.Mesh(p.geo,t.mats[p.mat==="cor"||p.mat==="cor2"?p.mat+cor(it,p.quem):p.mat]);
      m.matrix.copy(matriz[k]);m.matrixAutoUpdate=false;m.userData.info=tip(it,p.quem);solido(m);alvos.push(m);
      if(p.arestas){const l=new THREE.LineSegments(p.arestas,t.linha);l.matrix.copy(matriz[k]);l.matrixAutoUpdate=false;cena.add(l)}
      const b=p.geo.boundingBox;for(const x of[b.min.x,b.max.x])for(const y of[b.min.y,b.max.y])for(const z of[b.min.z,b.max.z]){const v=V(x,y,z).applyMatrix4(matriz[k]);caixa.push(v)}
    }
    if(it.molde==="s"){ // placa na face da estrutura superior
      for(const f of[-1,1]){const X=f*(G.L/2-3.5-5.8),g=new THREE.BufferGeometry(); // o assento espelha o molde: por isso o u vem invertido
      g.setAttribute("position",new THREE.Float32BufferAttribute([X,34,f*23, X,34,-f*23, X,58,-f*23, X,34,f*23, X,58,-f*23, X,58,f*23],3));
      g.setAttribute("uv",new THREE.Float32BufferAttribute([1,0, 0,0, 0,1, 1,0, 0,1, 1,1],2));
      const m=new THREE.Mesh(g,placaSeg(it.i));m.matrix.copy(matriz[k]);m.matrixAutoUpdate=false;m.userData={proprio:true,info:tip(it)};cena.add(m);alvos.push(m)}
    }
  });
  // mancais dos rolos, agrupados por condição
  const porCor={};
  for(const s of maq.trechos){const lv=cor(maq.itens[s.item],"");(porCor[lv]||=[]).push(s)}
  const M=new THREE.Matrix4(),q=new THREE.Quaternion(),base=(s,u,v,z,sx,sy,sz,ang=0)=>M.compose(V(u,v,z),q.setFromAxisAngle(V(0,0,1),ang),V(sx,sy,sz)).premultiply(matriz[s.item]);
  const inst=(geo,mat,lista,pos,infos)=>{const m=new THREE.InstancedMesh(geo,mat,lista.length);lista.forEach((x,k)=>m.setMatrixAt(k,pos(x)));m.userData={proprio:false,infos};solido(m);return m};
  const bloco=moldes.mancal||=new THREE.RoundedBoxGeometry(1,1,1,2,.14);
  for(const[lv,lista]of Object.entries(porCor)){
    const todos=lista.flatMap(s=>s.mz.map(z=>({...s,z})));
    const gs=todos.map(s=>bloco.clone().applyMatrix4(base(s,s.u,s.lado*17,s.z,s.lu,13,5.6))),m=new THREE.Mesh(THREE.mergeGeometries(gs),t.mats["cor2"+lv]);
    gs.forEach(g=>g.dispose());m.userData={proprio:true,porFace:bloco.attributes.position.count/3,infos:todos.map(s=>s.info)};solido(m);alvos.push(m);
  }
  const pontas=maq.trechos.flatMap(s=>[-1,1].map(z=>({...s,z:z*s.ponta})));
  alvos.push(inst(t.rolo,t.mats.metal,pontas,s=>base(s,s.u,s.lado*13.5,s.z,s.r*.6,s.r*.6,3.4),pontas.map(s=>s.info)));
  maq.eixos=inst(t.rolo,t.mats.rolo,maq.rolos,s=>base(s,s.u,s.v,s.z,s.r,s.r,s.len),maq.rolos.map(s=>s.info));
  maq.eixos.castShadow=false;alvos.push(maq.eixos);
  maq.gira=()=>{maq.rolos.forEach((s,k)=>maq.eixos.setMatrixAt(k,base(s,s.u,s.v,s.z,s.r,s.r,s.len,-s.lado*tempo*VEL/s.r)));maq.eixos.instanceMatrix.needsUpdate=true};
  // placa
  const veio=maq.unico==null?[0,FIM]:[1,(maq.unico?G.L:G.LB)-1];
  maq.soltas=[];
  {
    const b=barra(veio[0],veio[1],t.placa);b.userData.proprio=true;cena.add(b);
    if(maq.unico==null)for(const[mat,solta]of[[t.placa,0],[t.placa2,SAI]]){const c=barra(FIM,FIM+PLACA,mat);c.userData={proprio:true,solta};cena.add(c);maq.soltas.push(c)}
    for(const tt of maq.unico==null?[FIM,FIM+PLACA+SAI]:veio)for(const z of[-G.W,G.W])caixa.push(V(...P(tt,0,z)));
  }
  // luz principal com sombras
  const centro=new THREE.Box3().setFromPoints(caixa).getCenter(V(0,0,0)),raio=Math.max(...caixa.map(p=>p.distanceTo(centro)));
  const sol=t.sol=new THREE.DirectionalLight(0xfff3e2,2.1);sol.position.copy(centro).add(V(.25,1,.7).normalize().multiplyScalar(raio*2));sol.target.position.copy(centro);
  sol.castShadow=true;sol.shadow.mapSize.set(4096,4096);Object.assign(sol.shadow.camera,{left:-raio,right:raio,top:raio,bottom:-raio,near:1,far:raio*4});sol.shadow.bias=-.0004;sol.shadow.normalBias=.8;
  const contra=new THREE.DirectionalLight(0x8fb8ff,.7);contra.position.set(-600,200,-500);
  cena.add(sol,sol.target,contra);t.r.shadowMap.needsUpdate=true;
  Object.assign(maq,{alvos,caixa,pronta:true,camera:new THREE.OrthographicCamera(-1,1,1,-1,1,12000)});
}
function projetor(){
  const cy=Math.cos(cam.yaw*Math.PI/180),sy=Math.sin(cam.yaw*Math.PI/180),cp=Math.cos(cam.pitch*Math.PI/180),sp=Math.sin(cam.pitch*Math.PI/180);
  // retorna [x de tela, y de tela]; eixos: direita, cima e direção do observador
  const dir=V(cy,0,sy),cima=V(sp*sy,cp,-sp*cy),olho=V(-sy*cp,sp,cy*cp);
  return Object.assign(([x,y,z])=>[x*dir.x+z*dir.z,-(x*cima.x+y*cima.y+z*cima.z)],{dir,cima,olho});
}
// enquadramento e rótulos: só mudam quando a câmera ou o tamanho mudam
function enquadra(){
  const cv=document.getElementById("maq"),proj=projetor();
  monta();
  let mx=1e9,my=1e9,Mx=-1e9,My=-1e9;
  const inclui=(x,y)=>{mx=Math.min(mx,x);Mx=Math.max(Mx,x);my=Math.min(my,y);My=Math.max(My,y)};
  for(const p of maq.caixa||[])inclui(...proj([p.x,p.y,p.z]));
  const rotulos=[];
  const livre=(x,y,lx,ly)=>!rotulos.some(o=>Math.abs(o.x-x)<lx&&Math.abs(o.y-y)<ly);
  const poe=(r,passo,lx,ly)=>{let{x,y}=r;for(let k=0;k<14&&!livre(x,y,lx,ly);k++)y+=passo;rotulos.push({...r,x,y,mx:lx/2-3,my:ly/2-3});inclui(x-lx/2,y-ly/2);inclui(x+lx/2,y+ly/2)};
  if(maq.unico==null)maq.itens.forEach(({i,d,m})=>{ // só os equipamentos em vermelho são identificados
    if(d.lv!=="fora")return;
    const[x0,y0]=proj(P(m,52,G.W+13)),[x,y]=proj(P(m,98,G.W+13));
    poe({eq:i,x0,y0,x,y,nome:i?"S"+i:"BENDER",lv:d.lv,tip:d.tip+"\nClique para abrir"},10,i?50:96,34);
  });
  else{const{i,d,m}=maq.itens[0],M=assento(m);
    d.cilindros.forEach((c,k)=>{const{x:u,z}=centroCil(!i,k),[x0,y0]=proj(V(u,104,z).applyMatrix4(M).toArray());
      poe({eq:i,x0,y0,x:x0,y:y0-34,nome:c.nome,valor:c.texto,lv:c.lv,tip:c.tip},-12,118,52)});
    const L=i?G.L:G.LB,a=proj(P(0,60,G.W+70)),b=proj(P(L,60,G.W+70)); // seta do sentido de lingotamento
    if(Math.hypot(b[0]-a[0],b[1]-a[1])>25){maq.seta=[a,b];for(const[x,y]of[a,b])inclui(x,y+22);inclui(Math.max(a[0],b[0])+190,a[1])}else maq.seta=null}
  if(mx>Mx){mx=my=0;Mx=900;My=500}
  const W=Mx-mx+28,H=My-my+28,larg=Math.max(300,cv.parentElement.clientWidth),escala=Math.min(larg/W,Math.max(400,innerHeight-(maq.unico==null?410:330))/H),alt=H*escala,
    dpr=Math.min(2.5,Math.max(1.6,window.devicePixelRatio||1),4096/larg); // desenha com mais pontos que a tela, para ficar nítido
  cv.style.width=larg+"px";cv.style.height=alt+"px";cv.width=Math.round(larg*dpr);cv.height=Math.round(alt*dpr);
  const ox=(larg-W*escala)/2+(14-mx)*escala,oy=(14-my)*escala;
  maq.cache={proj,rotulos,escala,dpr,ox,oy,larg,alt};
  const c=maq.camera;if(!c)return;
  c.left=-ox/escala;c.right=(larg-ox)/escala;c.top=oy/escala;c.bottom=(oy-alt)/escala;
  c.position.copy(proj.olho).multiplyScalar(4000);c.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(proj.dir,proj.cima,proj.olho));c.updateProjectionMatrix();c.updateMatrixWorld();
  if(tres.larg!==cv.width||tres.alt!==cv.height){tres.r.setSize(cv.width,cv.height,false);tres.larg=cv.width;tres.alt=cv.height}
}
function desenha(){
  const cv=document.getElementById("maq");if(!cv||!maq)return;
  if(!maq.cache)enquadra();
  const c=maq.cache,g=cv.getContext("2d");
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);
  if(tres){
    maq.gira();
    tres.faixas.offset.x=-((tempo*VEL)%52)/52;
    if(maq.soltas.length){const p=(tempo%CICLO)/CICLO;
      for(const o of maq.soltas)o.position.x=o.userData.solta+PLACA*p;tres.placa2.opacity=p<.6?1:Math.max(0,1-(p-.6)/.4)}
    tres.r.render(tres.cena,maq.camera);g.drawImage(tres.r.domElement,0,0);
  }
  g.setTransform(c.escala*c.dpr,0,0,c.escala*c.dpr,c.ox*c.dpr,c.oy*c.dpr);
  if(maq.seta){const[[xa,ya],[xb,yb]]=maq.seta,n=Math.hypot(xb-xa,yb-ya),u=(xb-xa)/n,v=(yb-ya)/n;
    g.strokeStyle=g.fillStyle="#22b8f0";g.lineWidth=4;g.beginPath();g.moveTo(xa,ya);g.lineTo(xb-u*8,yb-v*8);g.stroke();
    g.beginPath();g.moveTo(xb,yb);g.lineTo(xb-u*13-v*7,yb-v*13+u*7);g.lineTo(xb-u*13+v*7,yb-v*13-u*7);g.fill();
    g.textAlign="left";g.font='600 12px system-ui,"Segoe UI",sans-serif';g.fillText("Sentido de lingotamento",Math.max(xa,xb)+10,(ya+yb)/2+4)}
  g.textAlign="center";g.lineWidth=1;
  for(const r of c.rotulos){
    g.strokeStyle=CSS_COR[r.lv];g.beginPath();g.moveTo(r.x0,r.y0);g.lineTo(r.x,r.y);g.stroke()}
  for(const r of c.rotulos){ // caixas depois de todas as linhas, para nenhuma cortar um valor
    g.strokeStyle=CSS_COR[r.lv];g.fillStyle="#0b1424";g.beginPath();g.rect(r.x-r.mx,r.y-r.my,r.mx*2,r.my*2);g.fill();g.stroke();
    g.fillStyle="#eaf4ff";g.font=`600 ${r.valor?12:19}px system-ui,"Segoe UI",sans-serif`;g.fillText(r.nome,r.x,r.y+(r.valor?-6:7));
    if(r.valor){g.font='700 19px "Cascadia Mono",Consolas,monospace';g.fillStyle=CSS_COR[r.lv];g.fillText(r.valor,r.x,r.y+15)}
  }
}
function ciclo(agora){
  quadroId=0;if(!document.getElementById("maq"))return;
  if(anterior!==null)tempo+=Math.min(.1,(agora-anterior)/1000);
  anterior=agora;const ini=performance.now();desenha();
  // Computador sem placa de vídeo: para a animação em vez de travar o programa.
  tres.r.getContext().finish();lentos=performance.now()-ini>90?lentos+1:0;
  if(lentos>=5){animando=false;maq.aoPausar?.()}
  if(animando)quadroId=requestAnimationFrame(ciclo);
}
function toca(){cancelAnimationFrame(quadroId);anterior=null;quadroId=requestAnimationFrame(ciclo)}
function iniciaMaquina(){
  const cv=document.getElementById("maq");if(!cv)return;
  maq.cache=null;desenha();toca();
  const raio=new THREE.Raycaster();
  // o que está sob o ponteiro: rótulo ou a peça mais à frente
  const sob=ev=>{
    const c=maq.cache,r=cv.getBoundingClientRect(),px=ev.clientX-r.left,py=ev.clientY-r.top,x=(px-c.ox)/c.escala,y=(py-c.oy)/c.escala;
    const rot=c.rotulos.find(o=>Math.abs(x-o.x)<=o.mx&&Math.abs(y-o.y)<=o.my);
    if(rot)return {eq:rot.eq,tip:rot.tip};
    if(!maq.alvos)return;
    raio.setFromCamera(new THREE.Vector2(px/c.larg*2-1,1-py/c.alt*2),maq.camera);
    const h=raio.intersectObjects(maq.alvos,false)[0];
    if(h)return dica(h);
  };
  const dica=h=>{const u=h.object.userData;return u.info||u.infos[u.porFace?Math.floor(h.faceIndex/u.porFace):h.instanceId]};
  let ultimo=0;
  cv.onpointermove=ev=>{
    if(ev.timeStamp-ultimo<50)return;ultimo=ev.timeStamp;
    const tip=document.getElementById("dica"),h=arrasto?null:sob(ev);
    cv.style.cursor=h&&maq.unico==null?"pointer":"grab";
    if(!h){tip.style.display="none";return}
    tip.textContent=h.tip;tip.style.display="block";
    tip.style.left=Math.min(ev.clientX+12,innerWidth-tip.offsetWidth-8)+"px";tip.style.top=(ev.clientY+12)+"px";
  };
  cv.onpointerleave=()=>{document.getElementById("dica").style.display="none"};
  cv.onclick=ev=>{if(arrastou){arrastou=false;return}const h=sob(ev);if(h&&maq.unico==null)maq.aoAbrir(h.eq)};
}
function redesenha(){if(!maq||!document.getElementById("maq"))return;maq.cache=null;desenha()}
let pendente=false;
document.addEventListener("pointerdown",ev=>{arrastou=false;if(ev.target.id==="maq")arrasto={x:ev.clientX,y:ev.clientY,...cam}});
document.addEventListener("pointermove",ev=>{
  if(!arrasto)return;const dx=ev.clientX-arrasto.x,dy=ev.clientY-arrasto.y;
  if(Math.abs(dx)+Math.abs(dy)<5&&!arrastou)return;arrastou=true;
  cam={yaw:Math.max(-95,Math.min(95,arrasto.yaw+dx*.25)),pitch:Math.max(-10,Math.min(70,arrasto.pitch+dy*.25)),auto:cam.auto};
  if(!pendente){pendente=true;requestAnimationFrame(()=>{pendente=false;redesenha()})}
});
for(const e of["pointerup","pointercancel"])document.addEventListener(e,()=>{arrasto=null});
addEventListener("resize",redesenha);

return {
  disponivel:()=>Boolean(motor()),
  // dados: um item por equipamento {lv,tip,cilindros:[{lv,texto,tip}],rolls:[{tip}]}, com lv "ok", "fora" ou "vazio"
  mostrar(dados,{unico=null,aoAbrir,aoPausar}){
    reto=unico==null?"":"h";
    maq={...cena(dados,unico),aoAbrir,aoPausar};
    const partida=unico==null?"inicial":"equip";
    if(cam.auto!==partida)cam={yaw:VISTAS[partida][0],pitch:VISTAS[partida][1],auto:partida};
    iniciaMaquina();
  },
  vista(nome){const[yaw,pitch]=VISTAS[nome];cam={yaw,pitch,auto:cam.auto};redesenha()},
  animar(sim){animando=sim;lentos=0;if(sim)toca()},
  animando:()=>animando,
};
})();
