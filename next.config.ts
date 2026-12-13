export default {
  devIndicators:false,
  poweredByHeader:false,
  async headers(){
    return [{source:'/:path*',headers:[
      {key:'Referrer-Policy',value:'no-referrer'},
      {key:'X-Content-Type-Options',value:'nosniff'},
      {key:'X-Frame-Options',value:'DENY'},
      {key:'Content-Security-Policy',value:"base-uri 'self'; object-src 'none'; frame-ancestors 'none'"},
      {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=(self)'}
    ]}]
  }
}
