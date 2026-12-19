// Revision 12/13 improvements apply only to newly rendered scenes. Keep the
// original stage declarations intact for historical snapshots.
const {vnode}=require('./svg-layout.cjs');
function currentScene(tree,v){
  const code=v.nativeCode||'', fullBleed=/^4[ef]$/.test(code), grid=/^9/.test(code),photo=/^4[cd]$/.test(code);
  let photoIndex=0;
  const hero=v.imageWorkIds?.[0];
  const otherIds=(v.imageWorkIds||[]).filter((id,i,all)=>id&&id!==hero&&all.indexOf(id)===i).slice(0,4);
  const urlFor=id=>{const index=v.imageWorkIds.indexOf(id);return v.img['w'+index];};
  function singleArtwork(node){
    if(node.tag==='img'&&node.props['data-promotion-work'])return node;
    if(node.tag!=='div'||node.children.length!==1||node.props.style?.filter||node.props.style?.background||node.props.style?.backgroundColor)return null;
    return singleArtwork(node.children[0]);
  }
  function visit(node){
    if(!node||typeof node!=='object')return node;
    const props={...node.props},st={...(props.style||{})};
    let rawChildren=node.children||[];
    if(v.cropFrameLayout&&st.overflow==='hidden'&&rawChildren.length===1){
      const img=singleArtwork(rawChildren[0]);
      if(img&&v.artworkEdits?.find(e=>e.artworkId===img.props['data-promotion-work'])?.crop?.fit!=='layout'){
        // The artifacts contain stock-image staging boxes (e.g. Shop's 1190px
        // image behind an 860px clip). User crops must use the visible frame.
        props['data-promotion-frame']=img.props['data-promotion-work'];
        rawChildren=[{...img,props:{...img.props,style:{...img.props.style,position:'absolute',inset:'0',width:'100%',height:'100%',transform:'none'}}}];
      }
    }
    const children=rawChildren.map(visit);
    if(props['data-promotion-crop']==='')st.transform='none';
    if(node.tag==='img'&&props['data-promotion-work']){
      if(photo&&photoIndex++>=v.selectedWorkCount){delete props['data-promotion-work'];props.src='data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440"%3E%3Crect width="1080" height="1440" fill="%23eef0f4"/%3E%3C/svg%3E';}
      const id=props['data-promotion-work'],edit=v.artworkEdits?.find(e=>e.artworkId===id);
      const crop=v.singlePanorama?{fit:v.cropFit,zoom:v.cropZoom,x:v.cropX,y:v.cropY}:edit?.crop;
      // Missing settings mean the new default (cover). Explicit layout keeps
      // the artifact's image geometry and fit; it must survive draft saving.
      if(crop?.fit!=='layout'){
        st.objectFit=crop?.fit||'cover';
        if(crop){st.transform='none';props['data-promotion-crop-settings']=JSON.stringify(crop);if(v.cropFrameLayout)props['data-promotion-crop-space']='frame';}
      }
    }
    const text=children.length&&children.every(c=>['#text','span','br'].includes(c.tag));
    if(text&&Number.parseFloat(st.fontSize)>=36){
      st.overflowWrap='anywhere';
      st.WebkitLineClamp=st.WebkitLineClamp||4;
      if(!st.whiteSpace){st.abFitLines=Number(st.WebkitLineClamp);st.abMinFontSize=Math.max(24,Number.parseFloat(st.fontSize)*.55);}
      st.overflow='hidden';
    }
    if(/^4[cd]$/.test(code)&&text&&Number.parseFloat(st.fontSize)===72){st.WebkitLineClamp=2;st.abFitLines=2;}
    if(code==='10a'&&text&&Number.parseFloat(st.fontSize)===40){st.WebkitLineClamp=2;st.abFitLines=2;}
    if(grid&&st.whiteSpace==='nowrap'&&st.position==='absolute'){
      // The opening names share their row with artwork. Fit long names within
      // their allocated columns instead of letting them run off the canvas.
      st.width=st.left==='28px'?'650px':'644px';
      st.abFitLines=1;st.abMinFontSize=28;st.WebkitLineClamp=1;
    }
    if(grid&&text&&st.maxWidth==='7.5ch'){
      st.overflowWrap='anywhere';st.WebkitLineClamp=5;st.whiteSpace='normal';
      st.abFitLines=5;
    }
    if(fullBleed&&st.display==='grid'){
      st.gridTemplateColumns=`repeat(${Math.max(1,otherIds.length)},minmax(0,1fr))`;
      // Every other selected artwork appears exactly once; the hero is absent.
      node={...node,children:otherIds.map(id=>visit(vnode('div',{style:{position:'relative',minWidth:'0px'}},vnode('img',{src:urlFor(id),alt:'',style:{display:'block',width:'100%',height:'100%',objectFit:'cover',borderRadius:'12px'},'data-promotion-work':id}))))};
      return {...node,props:{...props,style:st}};
    }
    return {...node,props:{...props,style:st},children};
  }
  return visit(tree);
}
module.exports={currentScene};
