export const SETTINGS_KEY = "clearlabel-display-v1";

/** Applied before first paint so a large-text reader never sees the small page flash. */
export const SETTINGS_SCRIPT = `try{var s=JSON.parse(localStorage.getItem("${SETTINGS_KEY}")||"{}");var d=document.documentElement;if(s.size)d.dataset.size=s.size;if(s.contrast)d.dataset.contrast="high"}catch(e){}`;
