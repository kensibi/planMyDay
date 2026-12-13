self.addEventListener('push',event=>{
 event.waitUntil(self.registration.showNotification('Plan My Day',{body:'Your trip research has finished. Open the planner to review it.',tag:'plan-research'}))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(pages=>pages.length?pages[0].focus():self.clients.openWindow('/')))
})
