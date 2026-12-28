/* Stoq · palco 3D do Inventário (Usinagem e MACLED). Carregado só quando a área abre.
   Tudo gerado em código: geometria, texturas (torneado, escovado, jateado, nervuras) e estúdio de luz. */
  /* Ferramentas comuns das duas cenas */
export function ivG3(T,R,S,D){var U={},seed=7;function keep(x){D.push(x);return x}U.keep=keep;
    U.rnd=function(){seed=(seed*16807)%2147483647;return seed/2147483647};
    U.cv=function(w,h,f){var c=document.createElement('canvas');c.width=w;c.height=h||w;f(c.getContext('2d'),c.width,c.height);return c};
    U.tex=function(c,srgb){var t=keep(new T.CanvasTexture(c));t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(8,R.capabilities.getMaxAnisotropy());return t};
    /* relevo (altura em cinza) → mapa de normais */
    U.nrm=function(src,st){var w=src.width,h=src.height,g=src.getContext('2d').getImageData(0,0,w,h).data,c=document.createElement('canvas');c.width=w;c.height=h;var cx=c.getContext('2d'),o=cx.createImageData(w,h),d=o.data;
      function H(x,y){x=(x+w)%w;y=(y+h)%h;return g[(y*w+x)*4]}
      for(var y=0;y<h;y++)for(var x=0;x<w;x++){var dx=(H(x+1,y)-H(x-1,y))*st/255,dy=(H(x,y+1)-H(x,y-1))*st/255,l=Math.sqrt(dx*dx+dy*dy+1),i=(y*w+x)*4;d[i]=(-dx/l*.5+.5)*255;d[i+1]=(dy/l*.5+.5)*255;d[i+2]=(1/l*.5+.5)*255;d[i+3]=255}
      cx.putImageData(o,0,0);return U.tex(c)};
    var rnd=U.rnd;
    /* torneado: sulcos concêntricos finos, com passadas de ferramenta de profundidade variada */
    U.hTurned=U.cv(512,512,function(g){g.fillStyle='#808080';g.fillRect(0,0,512,512);var r=2,k=0;while(r<366){var v=96+rnd()*70|0;g.strokeStyle='rgb('+v+','+v+','+v+')';g.lineWidth=.6+rnd()*.9;g.beginPath();g.arc(256,256,r,0,7);g.stroke();r+=1.05+rnd()*.5;if(++k%40===0){g.strokeStyle='rgba(40,40,40,.6)';g.lineWidth=1.4;g.beginPath();g.arc(256,256,r,0,7);g.stroke()}}});
    U.hBrushed=U.cv(512,512,function(g){g.fillStyle='#808080';g.fillRect(0,0,512,512);for(var i=0;i<5200;i++){var v=70+rnd()*120|0;g.fillStyle='rgba('+v+','+v+','+v+','+(.18+rnd()*.35)+')';g.fillRect(rnd()*512-260,rnd()*512,160+rnd()*520,.5+rnd()*.9)}
      for(i=0;i<26;i++){g.strokeStyle='rgba(30,30,30,'+(.15+rnd()*.25)+')';g.lineWidth=.6;g.beginPath();var x=rnd()*512,y=rnd()*512;g.moveTo(x,y);g.lineTo(x+40+rnd()*120,y+(rnd()-.5)*30);g.stroke()}});
    U.hBlast=U.cv(256,256,function(g){var im=g.createImageData(256,256),d=im.data;for(var i=0;i<d.length;i+=4){var v=100+(rnd()*56|0);d[i]=d[i+1]=d[i+2]=v;d[i+3]=255}g.putImageData(im,0,0)});
    U.turned=U.tex(U.hTurned);U.turnedN=U.nrm(U.hTurned,2.2);
    U.brushed=U.tex(U.hBrushed);U.brushedN=U.nrm(U.hBrushed,1.4);
    U.blast=U.tex(U.hBlast);U.blastN=U.nrm(U.hBlast,1.2);U.blast.repeat.set(4,4);U.blastN.repeat.set(4,4);
    /* estúdio: softbox grande em cima, dois painéis laterais e contraluz, piso claro (PMREM 256, sem HDRI) */
    var es=new T.Scene();es.background=new T.Color(0x434951);
    function box(c,i,x,y,z,w,h){var m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(i),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);es.add(m)}
    box(0xffffff,9,0,9,1,9,3.2);box(0xe2ecff,4,-8,3.5,2,2.4,7);box(0xfff0e0,3.4,7.5,2.5,-3,2.4,6);box(0xffffff,2.2,0,2.2,9,12,1.6);box(0xffffff,1.6,-3,1.5,-8,5,1);box(0x9aa3ad,.9,6,-1,6,6,2);
    var esf=new T.Mesh(new T.PlaneGeometry(80,80),new T.MeshBasicMaterial({color:0x77777a}));esf.rotation.x=-Math.PI/2;esf.position.y=-2.4;es.add(esf);
    var pm=new T.PMREMGenerator(R),env=pm.fromScene(es,.03,.1,100,{size:256});S.environment=env.texture;keep(env);pm.dispose();
    es.traverse(function(o){if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose()});
    /* luz principal com sombra de verdade + céu/chão */
    var K=new T.DirectionalLight(0xffffff,2.2);K.position.set(3.2,6,3.6);K.castShadow=true;K.shadow.mapSize.set(1024,1024);K.shadow.bias=-.0004;K.shadow.normalBias=.02;K.shadow.radius=4;
    Object.assign(K.shadow.camera,{left:-4.2,right:4.2,top:3,bottom:-3,near:1,far:16});S.add(K);U.K=K;
    var F=new T.DirectionalLight(0xdfe8ff,.45);F.position.set(-4,2.5,-2);S.add(F);
    S.add(new T.HemisphereLight(0xf4f6f8,0x8f8b84,.5));
    /* sombra de contato macia (parada) para assentar as peças */
    var bl=U.tex(U.cv(256,256,function(g){var r=g.createRadialGradient(128,128,0,128,128,128);r.addColorStop(0,'rgba(0,0,0,.55)');r.addColorStop(.5,'rgba(0,0,0,.22)');r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,256,256)}),true);
    U.blob=function(x,y,z,w,d,o){var m=new T.Mesh(keep(new T.PlaneGeometry(1,1)),keep(new T.MeshBasicMaterial({map:bl,transparent:true,depthWrite:false,opacity:o||.6})));m.rotation.x=-Math.PI/2;m.position.set(x,y,z);m.scale.set(w,d,1);m.renderOrder=-1;S.add(m);return m};
    U.catcher=function(y,w,d,o){var m=new T.Mesh(keep(new T.PlaneGeometry(w,d)),keep(new T.ShadowMaterial({opacity:o||.18})));m.rotation.x=-Math.PI/2;m.position.y=y;m.receiveShadow=true;S.add(m);return m};
    U.mesh=function(g,m,cast){var x=new T.Mesh(keep(g),m);x.castShadow=cast!==false;x.receiveShadow=true;return x};
    /* forma: retângulo arredondado (para chapas e perfis) */
    U.rr=function(w,h,r){var s=new T.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s};
    U.hex=function(r){var s=new T.Shape();for(var i=0;i<6;i++){var a=i/6*Math.PI*2+Math.PI/6;i?s.lineTo(Math.cos(a)*r,Math.sin(a)*r):s.moveTo(Math.cos(a)*r,Math.sin(a)*r)}s.closePath();return s};
    U.circ=function(r,cw){var p=new T.Path();p.absarc(0,0,r,0,Math.PI*2,!!cw);return p};
    return U}

  /* --- Usinagem: par de engrenagens sobre chapa de ferramentaria + flange girando no mancal --- */
export function ivSceneUs(T,S,U){var keep=U.keep,mesh=U.mesh;
    function face(t,R){var c=t.clone();c.needsUpdate=true;c.repeat.set(1/(2*R),1/(2*R));c.offset.set(.5,.5);keep(c);return c}
    function steelFor(R){return keep(new T.MeshPhysicalMaterial({color:0xb7bec6,metalness:1,roughness:.24,roughnessMap:face(U.turned,R),normalMap:face(U.turnedN,R),normalScale:new T.Vector2(.55,.55),clearcoat:.15,clearcoatRoughness:.3}))}
    var mSteelB=keep(new T.MeshPhysicalMaterial({color:0xb9c0c7,metalness:1,roughness:.34,roughnessMap:U.brushed,normalMap:U.brushedN,normalScale:new T.Vector2(.35,.35)}));
    var mOrange=keep(new T.MeshPhysicalMaterial({color:0xE86B24,metalness:.55,roughness:.38,roughnessMap:U.blast,normalMap:U.blastN,normalScale:new T.Vector2(.25,.25),clearcoat:.35,clearcoatRoughness:.35}));
    var mBlack=keep(new T.MeshPhysicalMaterial({color:0x1c2026,metalness:.8,roughness:.36,roughnessMap:U.brushed,normalMap:U.brushedN,normalScale:new T.Vector2(.2,.2)}));
    var mOxide=keep(new T.MeshStandardMaterial({color:0x22262b,metalness:.7,roughness:.42}));
    var mZinc=keep(new T.MeshPhysicalMaterial({color:0x9aa3ad,metalness:.9,roughness:.26,roughnessMap:U.blast,normalMap:U.blastN,normalScale:new T.Vector2(.2,.2)}));
    var mHole=keep(new T.MeshStandardMaterial({color:0x07090b,metalness:.3,roughness:.8}));
    var pb=U.brushed.clone();pb.needsUpdate=true;pb.repeat.set(.18,.5);keep(pb);var pbn=U.brushedN.clone();pbn.needsUpdate=true;pbn.repeat.set(.18,.5);keep(pbn);
    var mPlate=keep(new T.MeshPhysicalMaterial({color:0x5a616a,metalness:.85,roughness:.42,roughnessMap:pb,normalMap:pbn,normalScale:new T.Vector2(.4,.4),clearcoat:.2,clearcoatRoughness:.5}));
    /* chapa de ferramentaria com rasgos em T e chanfro */
    var PW=7.4,PD=4.2,PH=.26,pg=new T.ExtrudeGeometry(U.rr(PW,PD,.12),{depth:PH,bevelEnabled:true,bevelThickness:.03,bevelSize:.03,bevelSegments:2,curveSegments:6});pg.rotateX(-Math.PI/2);pg.translate(0,-PH-.03,0);
    var plate=mesh(pg,mPlate,false);S.add(plate);
    [-1.3,0,1.3].forEach(function(z){var s=mesh(new T.BoxGeometry(PW-.4,.012,.16),mHole,false);s.position.set(0,.001,z);S.add(s);var l=mesh(new T.BoxGeometry(PW-.4,.006,.012),mZinc,false);l.position.set(0,.004,z-.086);S.add(l)});
    U.catcher(-PH-.06,14,9,.22);U.blob(0,-PH-.059,0,PW*1.18,PD*1.3,.5);
    /* engrenagem de dente evolvente, chanfro fino, furos de alívio, furo com rasgo de chaveta */
    function gear(z,m,th,holes,hr,key){var rp=z*m/2,ra=rp+m,rf=rp-1.25*m,rb=rp*Math.cos(20*Math.PI/180),r0=Math.max(rb,rf),sh=new T.Shape(),tw=Math.PI*2/z,n=6;
      function inv(r){var a=Math.sqrt(Math.max(0,r*r/(rb*rb)-1));return a-Math.atan(a)}
      var half=Math.PI/(2*z)+inv(rp),first=true;
      for(var i=0;i<z;i++){var c0=i*tw,P=[[rf,c0-tw/2],[rf,c0-tw/2+tw*.12]];
        for(var j=0;j<=n;j++){var r=r0+(ra-r0)*j/n;P.push([r,c0-half+inv(r)])}
        for(j=n;j>=0;j--){r=r0+(ra-r0)*j/n;P.push([r,c0+half-inv(r)])}
        P.forEach(function(p){var x=Math.cos(p[1])*p[0],y=Math.sin(p[1])*p[0];if(first){sh.moveTo(x,y);first=false}else sh.lineTo(x,y)})}
      sh.closePath();
      var bo=rp*.2;if(key){var kw=bo*.34,a0=Math.asin(kw/bo),hb=new T.Path();hb.moveTo(Math.cos(a0)*bo,kw);hb.absarc(0,0,bo,a0,Math.PI*2-a0,false);hb.lineTo(bo+kw*1.2,-kw);hb.lineTo(bo+kw*1.2,kw);hb.closePath();sh.holes.push(hb)}else sh.holes.push(U.circ(bo,true));
      for(var h=0;h<holes;h++){var a=h/holes*Math.PI*2+tw/2,p=new T.Path();p.absarc(Math.cos(a)*rp*.56,Math.sin(a)*rp*.56,rp*hr,0,Math.PI*2,true);sh.holes.push(p)}
      var g=new T.ExtrudeGeometry(sh,{depth:th,bevelEnabled:true,bevelThickness:m*.12,bevelSize:m*.09,bevelSegments:3,curveSegments:14});g.translate(0,0,-th/2);g.rotateX(-Math.PI/2);g.computeVertexNormals();return {g:g,rp:rp,ra:ra,top:th/2+m*.12,bo:bo}}
    /* gravação a laser no rosto da engrenagem (texto em arco) */
    function engr(R,lines,col){var c=U.cv(1024,1024,function(g){g.clearRect(0,0,1024,1024);g.translate(512,512);g.fillStyle=col||'rgba(28,30,33,.62)';g.font='600 34px "Geist Mono",ui-monospace,monospace';g.textBaseline='middle';
        lines.forEach(function(L){var s=L[0],rr=L[1],a=L[2],step=L[3]||.062;for(var i=0;i<s.length;i++){g.save();g.rotate(a+i*step);g.translate(0,-rr);g.fillText(s[i],-9,0);g.restore()}})});
      return keep(new T.MeshStandardMaterial({map:U.tex(c,true),transparent:true,depthWrite:false,metalness:.6,roughness:.7,polygonOffset:true,polygonOffsetFactor:-2}))}
    var Z1=30,Z2=18,MOD=.1,A=gear(Z1,MOD,.36,6,.17,true),B=gear(Z2,MOD,.36,4,.16,false);
    var gA=new T.Group(),gB=new T.Group(),mA=steelFor(A.ra),mB=mOrange;
    gA.add(mesh(A.g,mA));gB.add(mesh(B.g,mB));
    var eA=new T.Mesh(keep(new T.PlaneGeometry(A.rp*1.62,A.rp*1.62)),engr(A.rp*.81,[['Z30 · M1 · 20° · AISI 4140',405,-1.25,.058],['TEMP. 52 HRC',405,1.7,.058]]));eA.rotation.x=-Math.PI/2;eA.position.y=A.top+.002;gA.add(eA);
    var eB=new T.Mesh(keep(new T.PlaneGeometry(B.rp*1.5,B.rp*1.5)),engr(B.rp*.75,[['Z18 · M1',430,-.42,.09]],'rgba(255,236,220,.55)'));eB.rotation.x=-Math.PI/2;eB.position.y=B.top+.002;gB.add(eB);
    /* cubo com colar, parafuso de fixação (allen), eixo retificado com rasgo e anel elástico */
    var hub=mesh(new T.CylinderGeometry(A.rp*.34,A.rp*.36,.6,56),mSteelB);hub.position.y=.12;gA.add(hub);
    var hubC=mesh(new T.TorusGeometry(A.rp*.345,.014,8,56),mSteelB);hubC.rotation.x=Math.PI/2;hubC.position.y=.42;gA.add(hubC);
    var ss=mesh(new T.CylinderGeometry(.04,.04,.03,16),mHole,false);ss.rotation.z=Math.PI/2;ss.position.set(A.rp*.355,.24,0);gA.add(ss);
    var ssh=mesh(new T.CylinderGeometry(.018,.018,.032,6),mOxide,false);ssh.rotation.z=Math.PI/2;ssh.position.set(A.rp*.362,.24,0);gA.add(ssh);
    var shR=A.bo*.97,shaft=mesh(new T.CylinderGeometry(shR,shR,1.55,40),mBlack);shaft.position.y=.56;gA.add(shaft);
    var shC=mesh(new T.CylinderGeometry(shR*.86,shR,.05,40),mBlack);shC.position.y=1.36;gA.add(shC);
    var kg=mesh(new T.BoxGeometry(shR*.5,.7,shR*.4),mHole,false);kg.position.set(shR*.86,.98,0);gA.add(kg);
    var key=mesh(new T.BoxGeometry(A.bo*.4,.5,A.bo*.62),mOxide);key.position.set(A.bo*1.06,.12,0);gA.add(key);
    var ring=mesh(new T.TorusGeometry(shR*1.02,.012,6,40,Math.PI*1.8),mOxide);ring.rotation.x=Math.PI/2;ring.position.y=1.15;gA.add(ring);
    /* porca sextavada com arruela e ponta de rosca */
    var wsh=mesh(new T.CylinderGeometry(B.rp*.4,B.rp*.4,.035,40),mZinc);wsh.position.y=B.top+.018;gB.add(wsh);
    var nG=new T.ExtrudeGeometry(U.hex(B.rp*.33),{depth:.17,bevelEnabled:true,bevelThickness:.025,bevelSize:.02,bevelSegments:2});nG.rotateX(-Math.PI/2);nG.translate(0,B.top+.04,0);var nut=mesh(nG,mZinc);gB.add(nut);
    var bolt=mesh(new T.CylinderGeometry(B.rp*.15,B.rp*.15,.38,24),mZinc);bolt.position.y=B.top+.2;gB.add(bolt);
    for(var t=0;t<4;t++){var th2=mesh(new T.TorusGeometry(B.rp*.15,.008,5,24),mZinc,false);th2.rotation.x=Math.PI/2;th2.position.y=B.top+.29+t*.024;gB.add(th2)}
    /* centros na distância exata dos círculos primitivos */
    var dist=A.rp+B.rp,PH0=-.42,y0=.22;gA.position.set(-1.25,y0,.25);gB.position.set(gA.position.x+dist*Math.cos(PH0),y0,gA.position.z-dist*Math.sin(PH0));
    /* pinos de apoio das engrenagens na chapa */
    [gA,gB].forEach(function(g,i){var p=mesh(new T.CylinderGeometry(i?.14:.2,i?.16:.24,y0-.15,32),mSteelB);p.position.set(g.position.x,(y0-.15)/2,g.position.z);S.add(p)});
    /* flange usinado de pé, girando num mancal */
    var fR=.92,fS=new T.Shape();fS.absarc(0,0,fR,0,Math.PI*2,false);fS.holes.push(U.circ(.26,true));
    for(var k=0;k<8;k++){var fa=k/8*Math.PI*2+Math.PI/8,fp=new T.Path();fp.absarc(Math.cos(fa)*.68,Math.sin(fa)*.68,.075,0,Math.PI*2,true);fS.holes.push(fp)}
    var fG=new T.ExtrudeGeometry(fS,{depth:.16,bevelEnabled:true,bevelThickness:.022,bevelSize:.02,bevelSegments:3,curveSegments:24});fG.translate(0,0,-.08);
    var fd=new T.Group(),fl=new T.Group(),mF=steelFor(fR);fd.add(mesh(fG,mF));
    var bS=new T.Shape();bS.absarc(0,0,.46,0,Math.PI*2,false);bS.holes.push(U.circ(.26,true));
    var bG=new T.ExtrudeGeometry(bS,{depth:.2,bevelEnabled:true,bevelThickness:.02,bevelSize:.018,bevelSegments:3,curveSegments:24});bG.translate(0,0,.08);fd.add(mesh(bG,mF));
    var cb=mesh(new T.TorusGeometry(.265,.012,6,40),mSteelB,false);cb.position.z=.3;fd.add(cb);
    /* parafusos allen em 4 dos 8 furos */
    for(k=0;k<8;k+=2){var a2=k/8*Math.PI*2+Math.PI/8,hx=Math.cos(a2)*.68,hy=Math.sin(a2)*.68;
      var hd=mesh(new T.CylinderGeometry(.1,.1,.09,28),mOxide);hd.rotation.x=Math.PI/2;hd.position.set(hx,hy,.15);fd.add(hd);
      var so=mesh(new T.CylinderGeometry(.045,.045,.02,6),mHole,false);so.rotation.x=Math.PI/2;so.position.set(hx,hy,.196);fd.add(so)}
    fl.add(fd);
    var spn=mesh(new T.CylinderGeometry(.25,.25,.7,32),mBlack);spn.rotation.x=Math.PI/2;spn.position.z=-.25;fl.add(spn);
    var blk=new T.ExtrudeGeometry(U.rr(.9,.5,.06),{depth:.5,bevelEnabled:true,bevelThickness:.02,bevelSize:.02,bevelSegments:2});blk.translate(0,0,-.75);var pbk=mesh(blk,mSteelB);pbk.position.y=-fR+.25;fl.add(pbk);
    var bas=mesh(new T.BoxGeometry(1.1,.14,.7),mSteelB);bas.position.set(0,-fR-.03,-.5);fl.add(bas);
    for(k=-1;k<=1;k+=2){var bh=mesh(new T.CylinderGeometry(.06,.06,.06,6),mOxide);bh.position.set(k*.45,-fR+.07,-.5);fl.add(bh)}
    var fly=fR+.1;fl.position.set(gB.position.x+1.9,fly,gB.position.z-.55);fl.rotation.y=-.62;
    S.add(gA,gB,fl);
    U.blob(gA.position.x,.002,gA.position.z,A.ra*2.4,A.ra*2.4,.35);U.blob(gB.position.x,.002,gB.position.z,B.ra*2.5,B.ra*2.5,.35);
    /* engrenamento: ω2 = −ω1·Z1/Z2; fase com um dente de Z1 no vão de Z2 */
    var W1=.2,W2=-W1*Z1/Z2,WF=.25,aA=PH0,aB=PH0+Math.PI+Math.PI/Z2,aF=0;
    return {look:new T.Vector3(.2,.3,-.1),base:function(as){var f=as<1.7?1.5:as<2.2?1.15:1;return [.4*f,3.1*f,7*f]},
      pose:function(){gA.rotation.y=aA;gB.rotation.y=aB;fd.rotation.z=aF},
      tick:function(dt){aA+=W1*dt;aB+=W2*dt;aF+=WF*dt}}}

  /* --- MACLED: luminária redonda (high bay com aletas e alça) e luminária linear Ex, como nas fotos --- */
export function ivSceneMl(T,S,U){var keep=U.keep,mesh=U.mesh,rnd=U.rnd;
    var mGrey=keep(new T.MeshPhysicalMaterial({color:0xb8bcbf,metalness:.35,roughness:.5,roughnessMap:U.blast,normalMap:U.blastN,normalScale:new T.Vector2(.35,.35),clearcoat:.25,clearcoatRoughness:.5}));
    var mDark=keep(new T.MeshPhysicalMaterial({color:0x5b6166,metalness:.5,roughness:.48,roughnessMap:U.blast,normalMap:U.blastN,normalScale:new T.Vector2(.3,.3)}));
    var mGalv=keep(new T.MeshPhysicalMaterial({color:0x8f979e,metalness:.9,roughness:.32,roughnessMap:U.brushed,normalMap:U.brushedN,normalScale:new T.Vector2(.25,.25)}));
    var mBoard=keep(new T.MeshStandardMaterial({color:0xdcdcd6,roughness:.55,metalness:0}));
    var mBlackP=keep(new T.MeshStandardMaterial({color:0x1d2124,roughness:.55,metalness:.1}));
    var mBrass=keep(new T.MeshPhysicalMaterial({color:0x3a3f44,metalness:.85,roughness:.3}));
    var mGlass=keep(new T.MeshPhysicalMaterial({color:0xffffff,metalness:0,roughness:.04,transparent:true,opacity:.16,clearcoat:1,clearcoatRoughness:.02,depthWrite:false}));
    var mGask=keep(new T.MeshStandardMaterial({color:0x2a2e31,roughness:.85}));
    U.catcher(-1.12,14,9,.2);
    /* ===== redonda ===== */
    var hb=new T.Group(),face=new T.Group();hb.add(face);
    /* anel externo com janelas (coroa de ventilação) */
    var oS=new T.Shape();oS.absarc(0,0,1.36,0,Math.PI*2,false);oS.holes.push(U.circ(1.0,true));
    var NW=26;for(var i=0;i<NW;i++){var a0=i/NW*Math.PI*2+.04,a1=a0+Math.PI*2/NW*.62,r1=1.08,r2=1.27,p=new T.Path();p.moveTo(Math.cos(a0)*r1,Math.sin(a0)*r1);p.absarc(0,0,r2,a0,a1,false);p.lineTo(Math.cos(a1)*r1,Math.sin(a1)*r1);p.absarc(0,0,r1,a1,a0,true);oS.holes.push(p)}
    var oG=new T.ExtrudeGeometry(oS,{depth:.16,bevelEnabled:true,bevelThickness:.03,bevelSize:.03,bevelSegments:3,curveSegments:48});face.add(mesh(oG,mGrey));
    /* raios internos e aro do vidro */
    var back=mesh(new T.CylinderGeometry(1.3,1.3,.04,64),mDark,false);back.rotation.x=Math.PI/2;back.position.z=-.01;face.add(back);
    var bz=mesh(new T.TorusGeometry(1.0,.055,12,72),mGrey);bz.position.z=.17;face.add(bz);
    var bz2=mesh(new T.TorusGeometry(.93,.025,8,72),mDark);bz2.position.z=.12;face.add(bz2);
    for(i=0;i<4;i++){var sc2=mesh(new T.CylinderGeometry(.03,.03,.03,6),mDark,false);sc2.rotation.x=Math.PI/2;var aa=i/4*Math.PI*2+Math.PI/4;sc2.position.set(Math.cos(aa)*1.0,Math.sin(aa)*1.0,.23);face.add(sc2)}
    /* placa de LED + lentes; acendem em anéis do centro para fora */
    var brd=mesh(new T.CylinderGeometry(.92,.92,.04,64),mBoard,false);brd.rotation.x=Math.PI/2;brd.position.z=.05;face.add(brd);
    var rings=[],ledG=keep(new T.SphereGeometry(.042,14,8,0,Math.PI*2,0,Math.PI/2));ledG.rotateX(Math.PI/2);
    var pts=[[0,0]];for(var rr=1;rr<=5;rr++){var nn=rr*6+(rr>3?2:0);for(var j=0;j<nn;j++){var an=j/nn*Math.PI*2+rr*.3;pts.push([Math.cos(an)*rr*.155,Math.sin(an)*rr*.155,rr])}}
    for(rr=0;rr<=5;rr++){var P2=pts.filter(function(q){return (q[2]||0)===rr});var mt=keep(new T.MeshStandardMaterial({color:0xfdf8ee,emissive:0xfff1d6,emissiveIntensity:0,roughness:.2}));var im=new T.InstancedMesh(ledG,mt,P2.length),mm=new T.Matrix4();P2.forEach(function(q,k){mm.makeTranslation(q[0],q[1],.07);im.setMatrixAt(k,mm)});face.add(im);rings.push(mt)}
    var gl=mesh(new T.CylinderGeometry(.93,.93,.02,64),mGlass,false);gl.rotation.x=Math.PI/2;gl.position.z=.13;gl.castShadow=false;face.add(gl);
    /* brilho dos LEDs (sem pós-processamento): disco aditivo na frente */
    var glow=new T.Mesh(keep(new T.PlaneGeometry(2.6,2.6)),keep(new T.MeshBasicMaterial({map:U.tex(U.cv(256,256,function(g){var r=g.createRadialGradient(128,128,10,128,128,128);r.addColorStop(0,'rgba(255,244,222,.95)');r.addColorStop(.42,'rgba(255,238,210,.45)');r.addColorStop(1,'rgba(255,238,210,0)');g.fillStyle=r;g.fillRect(0,0,256,256)}),true),transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0})));glow.position.z=.2;face.add(glow);
    /* corpo de trás com aletas radiais (dissipador fundido) e caixa do driver */
    var body=mesh(new T.CylinderGeometry(1.02,.9,.42,64),mDark);body.rotation.x=Math.PI/2;body.position.z=-.22;hb.add(body);
    var fin=keep(new T.BoxGeometry(.035,.48,.5));for(i=0;i<44;i++){var fa=i/44*Math.PI*2,f=new T.Mesh(fin,mDark);f.castShadow=true;f.position.set(Math.cos(fa)*1.0,Math.sin(fa)*1.0,-.24);f.rotation.z=fa-Math.PI/2;f.scale.y=.75+(i%2)*.25;hb.add(f)}
    var drv=mesh(new T.CylinderGeometry(.42,.46,.34,40),mDark);drv.rotation.x=Math.PI/2;drv.position.z=-.6;hb.add(drv);
    var gld=mesh(new T.CylinderGeometry(.08,.08,.16,6),mBrass);gld.position.set(0,-.48,-.6);hb.add(gld);
    /* alça em U galvanizada com manípulos */
    var br=new T.Group(),bw=.08;[[-1.18,0],[1.18,0]].forEach(function(q){var s=mesh(new T.BoxGeometry(bw,.95,.22),mGalv);s.position.set(q[0],.5,-.6);br.add(s)});
    var top=mesh(new T.BoxGeometry(2.44,bw,.22),mGalv);top.position.set(0,.98,-.6);br.add(top);
    [-1,1].forEach(function(sx){var kn=mesh(new T.CylinderGeometry(.1,.1,.1,20),mBlackP);kn.rotation.z=Math.PI/2;kn.position.set(sx*1.25,.1,-.6);br.add(kn);var ax=mesh(new T.CylinderGeometry(.04,.04,.18,12),mGalv);ax.rotation.z=Math.PI/2;ax.position.set(sx*1.1,.1,-.6);br.add(ax)});
    hb.add(br);hb.scale.setScalar(.82);hb.position.set(-1.65,.15,0);
    /* ===== linear Ex (base cinza, difusor nervurado, caixa de ligação, prensa-cabos) ===== */
    var ln=new T.Group(),L=3.2;
    var bsec=new T.Shape();bsec.moveTo(-.38,0);bsec.lineTo(.38,0);bsec.lineTo(.42,.2);bsec.lineTo(.47,.22);bsec.lineTo(.47,.27);bsec.lineTo(-.47,.27);bsec.lineTo(-.47,.22);bsec.lineTo(-.42,.2);bsec.closePath();
    var bgeo=new T.ExtrudeGeometry(bsec,{depth:L,bevelEnabled:true,bevelThickness:.04,bevelSize:.025,bevelSegments:3});bgeo.translate(0,0,-L/2);ln.add(mesh(bgeo,mGrey));
    var gk=mesh(new T.BoxGeometry(.9,.03,L-.02),mGask,false);gk.position.y=.3;ln.add(gk);
    /* difusor de policarbonato com nervuras (relevo listrado) */
    var rb=U.cv(256,64,function(g){for(var x=0;x<256;x++){var v=128+Math.sin(x/256*Math.PI*2*28)*110|0;g.fillStyle='rgb('+v+','+v+','+v+')';g.fillRect(x,0,1,64)}});var rbn=U.nrm(rb,3.5);rbn.repeat.set(1,1);
    var mDif=keep(new T.MeshPhysicalMaterial({color:0xf4f7fa,metalness:0,roughness:.18,normalMap:rbn,normalScale:new T.Vector2(.9,.9),transparent:true,opacity:.5,clearcoat:.8,clearcoatRoughness:.12,side:T.DoubleSide,depthWrite:false}));
    var dg=new T.CylinderGeometry(.43,.43,L-.25,48,1,true,-Math.PI/2,Math.PI);keep(dg);var dif=new T.Mesh(dg,mDif);dif.rotation.x=-Math.PI/2;dif.scale.set(1,1,.82);dif.position.y=.31;dif.rotation.y=0;ln.add(dif);
    var capG=keep(new T.SphereGeometry(.43,32,12,0,Math.PI,0,Math.PI/2));[-1,1].forEach(function(s){var c2=new T.Mesh(capG,mDif);c2.rotation.y=s>0?0:Math.PI;c2.scale.set(1,.82,.45);c2.position.set(0,.31,s*(L-.25)/2);ln.add(c2)});
    /* barra de LED e refletor dentro */
    var refl=mesh(new T.BoxGeometry(.62,.02,L-.5),mBoard,false);refl.position.y=.33;ln.add(refl);
    var strip=keep(new T.MeshStandardMaterial({color:0xfff8ec,emissive:0xfff0d4,emissiveIntensity:0,roughness:.3}));var st=new T.Mesh(keep(new T.BoxGeometry(.12,.025,L-.6)),strip);st.position.y=.355;ln.add(st);
    var dots=new T.InstancedMesh(keep(new T.BoxGeometry(.05,.02,.05)),strip,36),dm=new T.Matrix4();for(i=0;i<36;i++){dm.makeTranslation(0,.37,-(L-.7)/2+i*(L-.7)/35);dots.setMatrixAt(i,dm)}ln.add(dots);
    /* presilhas inox nas laterais */
    for(i=0;i<4;i++){[-1,1].forEach(function(s){var cl=mesh(new T.BoxGeometry(.04,.16,.12),mGalv);cl.position.set(s*.49,.3,-L/2+.5+i*(L-1)/3);ln.add(cl)})}
    /* caixa de ligação na ponta com bornes */
    var jb=mesh(new T.BoxGeometry(.7,.26,.5),mBoard);jb.position.set(0,.45,L/2-.45);jb.material=keep(new T.MeshPhysicalMaterial({color:0xe6e8e9,roughness:.4,clearcoat:.4}));ln.add(jb);
    for(i=0;i<5;i++){var tb=mesh(new T.BoxGeometry(.1,.1,.18),keep(new T.MeshStandardMaterial({color:i===4?0x8a9096:0xc9cdd0,roughness:.5})),false);tb.position.set(-.24+i*.12,.6,L/2-.45);ln.add(tb)}
    /* prensa-cabos na tampa da ponta */
    [-.2,.2].forEach(function(x){var gg=new T.Group();var h1=mesh(new T.CylinderGeometry(.09,.09,.08,6),mBrass);h1.rotation.x=Math.PI/2;gg.add(h1);var c1=mesh(new T.CylinderGeometry(.075,.08,.1,24),mBrass);c1.rotation.x=Math.PI/2;c1.position.z=.09;gg.add(c1);var d1=mesh(new T.SphereGeometry(.075,20,10,0,Math.PI*2,0,Math.PI/2),mBrass);d1.rotation.x=Math.PI/2;d1.position.z=.14;gg.add(d1);gg.position.set(x,.12,L/2+.06);ln.add(gg)});
    ln.position.set(1.55,-1.1,.2);ln.rotation.y=-1.05;
    S.add(hb,ln);U.blob(-1.65,-1.11,0,2.9,1.6,.4);U.blob(1.55,-1.105,.2,3.6,2.2,.5);
    var t=0,BY=.62,LY=-1.05;
    return {look:new T.Vector3(0,-.15,0),base:function(as){var f=as<1.7?1.65:as<2.2?1.2:1;return [.2*f,1.5*f,6.6*f]},
      pose:function(){var e=function(a,b){return Math.max(0,Math.min(1,(t-a)/b))};
        for(var r=0;r<rings.length;r++){var v=e(.5+r*.14,.35);rings[r].emissiveIntensity=v*v*1.15}
        glow.material.opacity=e(.9,1)*.22;var s=e(1.7,.6);strip.emissiveIntensity=s*s*2.2;
        hb.rotation.y=BY+Math.sin(t*.32)*.22;hb.rotation.x=-.08+Math.sin(t*.21)*.04;ln.rotation.y=LY+Math.sin(t*.27+1.3)*.12},
      tick:function(dt){t+=dt}}}

