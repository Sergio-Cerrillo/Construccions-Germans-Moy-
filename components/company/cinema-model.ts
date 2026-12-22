/** Scroll positions are reversible; texts follow the services already listed on the homepage. */
export const CINEMA_SCENES=[
 {label:'Una forma de construir',title:'Construimos espacios',accent:'extraordinarios.',description:'Arquitectura, oficio y atención a cada detalle.',x:50,y:50,scale:1},
 {label:'Obra nueva',title:'Todo empieza',accent:'con una visión.',description:'Construimos tu proyecto desde sus cimientos.',x:66,y:40,scale:1.13},
 {label:'Reformas integrales',title:'Una nueva vida.',accent:'Una nueva mirada.',description:'Transformamos espacios para darles una nueva vida.',x:71,y:58,scale:1.27},
 {label:'Interiorismo',title:'Cada detalle',accent:'marca la diferencia.',description:'Materiales, proporción y luz en una misma visión.',x:78,y:47,scale:1.39},
 {label:'Cocinas, baños y decoración',title:'Diseñados para vivir.',accent:'Pensados para sentir.',description:'Los espacios cotidianos, extraordinariamente bien resueltos.',x:69,y:63,scale:1.25},
 {label:'Construccions Germans Moya',title:'Tu proyecto.',accent:'Nuestra experiencia.',description:'Damos forma al espacio que imaginas.',x:50,y:50,scale:1.04}
] as const
export const clamp=(value:number)=>Math.max(0,Math.min(1,value))
export function sceneAt(progress:number){return Math.min(CINEMA_SCENES.length-1,Math.floor(clamp(progress)*CINEMA_SCENES.length))}
export function sceneOpacity(progress:number,index:number){const p=clamp(progress)*CINEMA_SCENES.length-index;if(p<0||p>1)return 0;return Math.min(1,p/.16,(1-p)/.14)}
export function frameAt(progress:number,count:number){return Math.round(clamp(progress)*Math.max(0,count-1))}
export function cameraAt(progress:number){const p=clamp(progress)*(CINEMA_SCENES.length-1),i=Math.floor(p),t=p-i,a=CINEMA_SCENES[i],b=CINEMA_SCENES[Math.min(i+1,CINEMA_SCENES.length-1)],ease=t*t*(3-2*t);return {x:a.x+(b.x-a.x)*ease,y:a.y+(b.y-a.y)*ease,scale:a.scale+(b.scale-a.scale)*ease}}
