import './style.css'
export const metadata={title:'Plan My Day | Local escapes',description:'Find nearby places and plan a day or weekend around your location.'}
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="en"><body>{children}</body></html>
}
