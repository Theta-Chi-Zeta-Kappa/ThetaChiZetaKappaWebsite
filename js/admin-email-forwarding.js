(function(){
  "use strict";
  const panel=document.getElementById("emailForwarding");
  if(!panel) return;
  const auth=window.TCZKAdminAuth;
  const form=panel.querySelector("form");
  const fields=form.elements;
  const status=panel.querySelector('[role="status"]');
  const contactFields=panel.querySelector("[data-contact-fields]");
  const officerIds=new Set(["president","recruitment","secretary","alumni","treasurer"]);
  const endpoint="/api/admin/email-forwarding";
  let systemAdmin=false;
  let data;

  function drawRoute(){
    const route=data.routes.find(item=>item.id===fields.route.value);
    if(!route) return;
    const officer=officerIds.has(route.id);
    const automatic=route.id==="admin";
    panel.querySelector("[data-forward-destination]").hidden=automatic;
    panel.querySelector("[data-forward-p0]").hidden=!automatic;
    fields.destination.value=route.config.destination;
    fields.destination.disabled=automatic||!systemAdmin&&!officer;
    fields.enabled.checked=route.config.enabled;
    fields.enabled.disabled=!systemAdmin;
    fields.publicEmail.value=route.config.publicEmail||(route.id==="president"?route.config.address:"");
    fields.publicPhone.value=route.config.publicPhone;
    fields.publishContact.checked=data.contactRoute===route.id;
    contactFields.hidden=!officer;
    contactFields.disabled=!systemAdmin||!officer;
    fields.save.disabled=!systemAdmin&&!officer;
  }

  async function load(selected){
    data=await auth.api(endpoint);
    fields.route.replaceChildren(...data.routes.map(item=>new Option(item.config.address,item.id)));
    if(selected&&data.routes.some(item=>item.id===selected)) fields.route.value=selected;
    const recent=data.status.map(item=>{
      const line=document.createElement("li");
      line.textContent=item.list_id + " · " + item.state + " · " + new Date(item.created_at*1000).toLocaleString();
      return line;
    });
    panel.querySelector("[data-forward-status]").replaceChildren(...recent);
    drawRoute();
    form.hidden=false;
  }

  fields.route.addEventListener("change",drawRoute);
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    const item=data.routes.find(route=>route.id===fields.route.value);
    if(!item) return;
    let phone=fields.publicPhone.value.trim().replace(/[\s().-]/g,"");
    if(/^\d{10}$/.test(phone)) phone="+1"+phone;
    else if(/^1\d{10}$/.test(phone)) phone="+"+phone;
    if(systemAdmin&&phone&&!/^\+[1-9]\d{7,14}$/.test(phone)){
      status.textContent="Enter a 10-digit US phone number or an international number starting with + and the country code.";
      fields.publicPhone.focus();
      return;
    }
    fields.save.disabled=true;
    fields.route.disabled=true;
    try{
      const body={id:item.id,revision:item.revision,destination:fields.destination.value};
      if(systemAdmin) Object.assign(body,{enabled:fields.enabled.checked,
        publicEmail:fields.publicEmail.value.trim(),publicPhone:phone,
        publishContact:fields.publishContact.checked});
      await auth.api(endpoint,{method:"PUT",body:JSON.stringify(body)});
      await load(item.id);
      status.textContent="Forwarding settings saved.";
    }catch(error){
      status.textContent=error.message;
      fields.save.disabled=!systemAdmin&&!officerIds.has(item.id);
    }finally{
      fields.route.disabled=false;
    }
  });

  auth.requireAuth().then(async session=>{
    if(!session||![0,1].includes(session.user.priority)) return;
    systemAdmin=session.user.priority===0;
    panel.hidden=false;
    try{await load();}catch(error){status.textContent=error.message;}
  });
})();
