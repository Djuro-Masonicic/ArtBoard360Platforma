export const analyticsPages=['home','artists','artist','gallery','artwork','portfolio','generator','qr','pricing','contact','other-public'] as const;
export function analyticsPage(path:string,collection=false):typeof analyticsPages[number]|null{
 const route=path.replace(/^\/artboard(?=\/|$)/,'')||'/';
 if(/^\/(?:admin|api|health|artist|login|prijava|placanje|pretplata|_next)(?:\/|$)/.test(route))return null;
 if(route==='/')return'home';if(route==='/umjetnici'||route==='/artists')return'artists';
 if(/^\/(?:umjetnik|artists)\/[^/]+\/(?:kolekcija|collections)\//.test(route))return'gallery';
 if(/^\/(?:umjetnik|artists)\/[^/]+$/.test(route))return collection?'gallery':'artist';
 if(route.startsWith('/portfolio-builder'))return'portfolio';if(route==='/generator')return'generator';
 if(route.startsWith('/qr'))return'qr';if(route==='/paketi')return'pricing';if(route==='/kontakt')return'contact';
 return null; // explicit allowlist, never collect arbitrary/private paths
}
