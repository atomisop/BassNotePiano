// Applies the saved sidebar choice (open or a rail of icons) before first paint, from a small inline script in the head, so the
// sidebar and the page never draw open and then snap to the rail after the app's code has loaded (a layout shift and a slow first
// effect on a slow phone). Same rule as SidebarToggle: no saved choice means a rail under 1024px and open from there up.
export const SIDEBAR_STORAGE_KEY = "bnp-sidebar-collapsed";

export const SIDEBAR_BOOT_SCRIPT = `(function(){try{var c=window.innerWidth<1024;var s=null;try{s=localStorage.getItem(${JSON.stringify(SIDEBAR_STORAGE_KEY)})}catch(e){}if(s!==null)c=s==="1";document.documentElement.dataset.sidebar=c?"collapsed":"open"}catch(e){}})();`;
