/* Responsive navigation: native modal focus containment for dashboard. */
const mobileLayout=matchMedia('(max-width: 760px)');
const publicLayout=matchMedia('(max-width: 1100px)');
const publicMenu=document.querySelector('#public-menu-toggle');
const publicNav=document.querySelector('#public-navigation');
function publicMenuClose(){publicMenu.setAttribute('aria-expanded','false');publicNav.classList.remove('nav-open')}
publicMenu.addEventListener('click',()=>{const open=publicMenu.getAttribute('aria-expanded')==='true';publicMenu.setAttribute('aria-expanded',String(!open));publicNav.classList.toggle('nav-open',!open)});
publicLayout.addEventListener('change',publicMenuClose);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&publicMenu.getAttribute('aria-expanded')==='true'){publicMenuClose();publicMenu.focus()}});
function setupMobileWorkspace(){
 const shell=document.querySelector('.workspace'),side=shell.querySelector('.side'),dialog=shell.querySelector('.mobile-drawer'),toggle=shell.querySelector('#workspace-menu-toggle');
 const close=()=>{if(dialog.open)dialog.close();};
 toggle.onclick=()=>{if(!mobileLayout.matches)return;dialog.append(side);dialog.showModal();toggle.setAttribute('aria-expanded','true');document.body.classList.add('drawer-open');side.querySelector('.drawer-close').focus()};
 side.querySelector('.drawer-close').onclick=close;
 dialog.addEventListener('click',e=>{if(e.target===dialog)close()});
 dialog.addEventListener('close',()=>{shell.prepend(side);toggle.setAttribute('aria-expanded','false');document.body.classList.remove('drawer-open');if(toggle.isConnected&&mobileLayout.matches)toggle.focus()});
 side.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{if(dialog.open){close();document.body.classList.remove('drawer-open')}},{capture:true}));
 const resize=()=>{if(!mobileLayout.matches)close()};
 // Renders replace the shell; one shared resize listener avoids retaining detached nodes.
 window.onworkspaceviewportchange=resize;
}
mobileLayout.addEventListener('change',()=>window.onworkspaceviewportchange?.());
