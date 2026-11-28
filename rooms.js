
const menu=document.querySelector('.menu'),links=document.querySelector('.navlinks');menu.addEventListener('click',()=>{const open=links.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));});links.addEventListener('click',e=>{if(e.target.tagName==='A'){links.classList.remove('open');menu.setAttribute('aria-expanded','false');}});
const copyEmailButton=document.getElementById('copy-email');
if(copyEmailButton){
  copyEmailButton.addEventListener('click',async()=>{
    const address='tansari1@umd.edu';
    const status=document.getElementById('copy-email-status');
    try{
      if(navigator.clipboard && window.isSecureContext){
        await navigator.clipboard.writeText(address);
      }else{
        const field=document.createElement('textarea');
        field.value=address;
        field.setAttribute('readonly','');
        field.style.position='fixed';
        field.style.opacity='0';
        document.body.appendChild(field);
        field.select();
        const success=document.execCommand('copy');
        field.remove();
        if(!success) throw new Error('Clipboard unavailable');
      }
      status.textContent='Copied!';
      copyEmailButton.textContent='Copied!';
    }catch(error){
      status.textContent='Copy unavailable. Select the visible address.';
      copyEmailButton.textContent='Copy email';
    }
  });
}

(function(){const nav=document.getElementById('lab-nav'),toggle=document.getElementById('lab-nav-toggle'),panel=document.getElementById('lab-nav-panel');function setOpen(open){toggle.setAttribute('aria-expanded',String(open));panel.hidden=!open;}toggle.addEventListener('click',()=>setOpen(panel.hidden));document.addEventListener('click',e=>{if(!nav.contains(e.target))setOpen(false);});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){setOpen(false);toggle.focus();}});panel.addEventListener('click',e=>{if(e.target.closest('a'))setOpen(false);});document.querySelector('.menu').addEventListener('click',()=>{if(!document.querySelector('.navlinks').classList.contains('open'))setOpen(false);});})();
