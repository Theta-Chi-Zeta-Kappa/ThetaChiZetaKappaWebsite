(() => {
  const api=window.TCZKAdminAuth.api;
  const fields=document.querySelector("#fields"), notice=document.querySelector("#notice");
  const workspace=document.querySelector("#workspace"), form=document.querySelector("#editor");
  let version=0, save;

  function field(label,type,value,choices) {
    const wrap=document.createElement("label");
    wrap.textContent=label;
    const input=document.createElement(choices?"select":type==="textarea"?"textarea":"input");
    if (choices) for (const [id,text] of choices) input.add(new Option(text,id));
    else if (type!=="textarea") input.type=type;
    if (type==="checkbox") input.checked=Boolean(value);
    else input.value=value??"";
    wrap.append(input); fields.append(wrap); return input;
  }
  function note(text) {
    const p=document.createElement("p");p.textContent=text;fields.append(p);return p;
  }
  function events(data,assets,selected) {
    const row=data.events.find(x=>x.id===selected)||{id:crypto.randomUUID(),status:"draft",revision:0};
    const choice=field("Recruitment event","",selected||"",[["","Add event"],...data.events.map(x=>[x.id,x.date+" · "+x.name+" ("+x.status+")"])]);
    choice.onchange=()=>{fields.replaceChildren();events(data,assets,choice.value);};
    note("Times are local to America/New_York. Leave both times empty for an all-day event.");
    const inputs={};
    for (const [key,label,type] of [["name","Title","text"],["date","Date","date"],["start","Start time","time"],["end","End time","time"],["location","Location","text"],["description","Description","textarea"],["link","Optional event link","url"]]) {
      inputs[key]=field(label,type,row[key]);inputs[key].required=["date","name"].includes(key);
    }
    inputs.image=field("Event photo","",""+(row.image||""),[["","Chapter logo"],...assets.map(x=>[x.path,x.path.split("/").pop()])]);
    inputs.status=field("Publication status","",row.status,["draft","published","archived"].map(x=>[x,x]));
    const past=field("Show in past events","checkbox",row.showPast);
    save=()=>({...Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value])),showPast:Number(past.checked),id:row.id,revision:row.revision});
  }
  function brothers(data,selected) {
    const profile=data.brothers.find(p=>p.id===selected)||{id:crypto.randomUUID(),revision:0,published:1};
    const choice=field("Brother profile","",selected||"",[["","Add brother"],...data.brothers.map(p=>[p.id,p.name+(p.alumni?" (alumni)":p.published?"":" (hidden)")])]);
    choice.onchange=()=>{fields.replaceChildren();brothers(data,choice.value);};
    const inputs={};
    for(const [key,label] of [["name","Name"],["major","Major"],["gradYear","Graduation year"],["position","Position"]]) {
      inputs[key]=field(label,"text",profile[key]);inputs[key].maxLength=200;
    }
    inputs.name.required=true;
    const suggestions=document.createElement("datalist");suggestions.id="officer-position-list";
    const refreshSuggestions=()=>suggestions.replaceChildren(...data.positions.map(name=>new Option(name)));
    refreshSuggestions();fields.append(suggestions);inputs.position.setAttribute("list",suggestions.id);
    const visible=field("Show on Meet the Brothers","checkbox",profile.published);
    visible.disabled=Boolean(profile.alumni);
    if(profile.revision){
      const statusButton=document.createElement("button");statusButton.type="button";statusButton.className="secondary-btn";
      statusButton.textContent=profile.alumni?"Restore to active membership":"Mark as alumni";
      fields.append(statusButton);
      statusButton.onclick=async()=>{
        const action=profile.alumni?"restore this member to active status (initially hidden)":"mark this member as alumni and remove their public card and portrait";
        const name=window.prompt("Type "+profile.name+" to "+action+".");
        if(name===null)return;
        if(name.trim()!==profile.name){notice.textContent="The name did not match. Membership status was unchanged.";return;}
        statusButton.disabled=true;
        try{
          await api("/api/admin/recruitment/alumni",{method:"PUT",body:JSON.stringify({id:profile.id,revision:profile.revision,alumni:profile.alumni?0:1,confirmedName:name})});
          await load(profile.id,profile.alumni?"Restored. Select Show on Meet the Brothers to publish.":"Marked as alumni and removed from Meet the Brothers.");
        }catch(error){notice.textContent=error.message;}finally{statusButton.disabled=false;}
      };
    }
    const upload=field("Portrait (JPEG, PNG or WebP, up to 5 MB)","file","");
    upload.accept="image/jpeg,image/png,image/webp";
    const preview=document.createElement("img");preview.alt="Portrait preview";
    preview.hidden=true;fields.append(preview);
    if(profile.portrait && profile.published){
      preview.src=window.TCZK_ADMIN_API+"/api/public/recruitment/brothers/"+profile.id+"/photo?v="+profile.portrait;
      preview.hidden=false;
    }
    upload.onchange=()=>{
      const file=upload.files[0];
      upload.setCustomValidity(file?.size>5*1024*1024?"Choose an image up to 5 MB.":"");
      if(file && upload.checkValidity()){
        const reader=new FileReader();reader.onload=()=>{preview.src=reader.result;preview.hidden=false;};reader.readAsDataURL(file);
      }
    };
    const remove=profile.portrait?field("Remove current portrait","checkbox",false):null;
    const orderPanel=document.createElement("details"),summary=document.createElement("summary");
    summary.textContent="Officer position order";orderPanel.append(summary);fields.prepend(orderPanel);
    const label=document.createElement("label");label.textContent="Positions, highest priority first (one per line)";
    const order=document.createElement("textarea");order.rows=9;order.value=data.positions.join("\n");
    label.append(order);orderPanel.append(label);
    const orderButton=document.createElement("button");orderButton.type="button";orderButton.className="secondary-btn";orderButton.textContent="Save position order";orderPanel.append(orderButton);
    orderButton.onclick=async()=>{
      const positions=order.value.split("\n").map(p=>p.trim()).filter(Boolean);
      orderButton.disabled=true;
      try{
        await api("/api/admin/recruitment/position-order",{method:"PUT",body:JSON.stringify({positions,revision:data.orderRevision})});
        data.positions=positions;data.orderRevision++;refreshSuggestions();
        notice.textContent="Position order saved.";
      }catch(error){notice.textContent=error.message;}finally{orderButton.disabled=false;}
    };
    save=()=>{
      const body=new FormData();
      for(const [key,input] of Object.entries(inputs))body.set(key,input.value);
      body.set("id",profile.id);body.set("revision",profile.revision);
      body.set("published",visible.checked?"1":"0");
      if(upload.files[0])body.set("photo",upload.files[0]);
      if(remove?.checked)body.set("removePhoto","1");
      return body;
    };
  }
  function contacts(data) {
    note("These names are public. Both contacts share the chapter recruitment alias. Adding a name does not add a forwarding recipient.");
    note(data.alias || "The recruitment alias is currently unavailable. Visitors can use the interest form.");
    const first=field("Primary recruitment chair","text",data.primaryName);first.required=true;
    const second=field("Secondary public contact (optional)","text",data.secondaryName);
    const p=note("P0 and P1 administrators manage the single private forwarding destination in Site Tools.");
    const user=window.TCZKAdminAuth.storedUser();
    if (user?.role==="admin" && [0,1].includes(Number(user.priority))) {
      const link=document.createElement("a");link.href="/admin/settings/";link.textContent="Open Site Tools";p.append(" ",link);
    }
    save=()=>({primaryName:first.value,secondaryName:second.value,revision:data.revision});
  }
  function section(){return ["events","contacts","brothers"].includes(location.hash.slice(1))?location.hash.slice(1):"brothers";}
  async function load(selected,message) {
    const stamp=++version, tab=section();
    workspace.hidden=true;notice.textContent="Loading…";fields.replaceChildren();
    document.querySelector("#sectionTitle").textContent="Recruitment · "+tab;
    try {
      const data=await api("/api/admin/recruitment/"+tab);
      const assets=tab==="events"?(await api("/api/admin/recruitment/images")).assets:[];
      if (stamp!==version) return;
      if (tab==="events") events(data,assets,selected);
      if (tab==="brothers") brothers(data,selected);
      if (tab==="contacts") contacts(data);
      workspace.hidden=false;notice.textContent=message||"";
    } catch(error){if(stamp===version)notice.textContent=error.message;}
  }
  form.onsubmit=async event=>{
    event.preventDefault();const tab=section(),body=save(),stamp=version;
    const button=form.querySelector('button[type="submit"]');button.disabled=true;
    try {
      await api("/api/admin/recruitment/"+tab,{method:"PUT",body:body instanceof FormData?body:JSON.stringify(body)});
      if(stamp===version)await load(body instanceof FormData?body.get("id"):body.slot||body.id,"Changes saved.");
    } catch(error){if(stamp===version)notice.textContent=error.message;}
    finally {button.disabled=false;}
  };
  window.addEventListener("hashchange",()=>load());
  load();
})();

