export const basePath=process.env.NEXT_PUBLIC_DESK_BASE_PATH||'';
export const lotHref=(id:string)=>basePath?'/view-lot?lot='+encodeURIComponent(id):'/lots/'+id;
export const certificateHref=(id:string)=>basePath?'/view-certificate?lot='+encodeURIComponent(id):'/certificate/'+id;
