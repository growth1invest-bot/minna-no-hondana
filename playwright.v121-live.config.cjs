const base=require('./playwright.v121.config.cjs');
module.exports={...base,testMatch:'**/book-search-v121.live.cjs',timeout:45000,
 projects:base.projects.filter(p=>['iphone-webkit','ipad-webkit'].includes(p.name)),webServer:undefined};
