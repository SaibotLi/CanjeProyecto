import {useEffect} from 'react'
export function CommercialPlansRedirect(){
 useEffect(()=>{window.location.replace('/planes/carta-digital')},[])
 return <a href="/planes/carta-digital">Ver planes</a>
}
