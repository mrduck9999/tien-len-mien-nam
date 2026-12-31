import {navigation,navCSS} from '../shared/navigation.js';
import {motoHTML,motoCommit} from './moto-release.js';
export function motoPage(){
 return motoHTML.replace('</head>','<meta name="moto-source-commit" content="'+motoCommit+'"><style>'+navCSS+'</style></head>').replace('<body>','<body>'+navigation('/moto')).replace('ANHEMBANKER ARCADE · OFFLINE','ANHEMBANKER ARCADE · LUYỆN TẬP').replace('Prototype độc lập','Đua xe một người + 5 bot');
}
