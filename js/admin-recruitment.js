(() => {
  const api=window.TCZKAdminAuth.api;
  const fields=document.querySelector("#fields"), notice=document.querySelector("#notice");
  const workspace=document.querySelector("#workspace"), form=document.querySelector("#editor");
  let version=0, save;

  function field(label,type,value,choices,parent=fields) {
    const wrap=document.createElement("label");
    wrap.textContent=label;
    const input=document.createElement(choices?"select":type==="textarea"?"textarea":"input");
    if (choices) for (const [id,text] of choices) input.add(new Option(text,id));
    else if (type!=="textarea") input.type=type;
    if (type==="checkbox") input.checked=Boolean(value);
    else input.value=value??"";
    wrap.append(input); parent.append(wrap); return input;
  }
  function note(text) {
    const p=document.createElement("p");p.textContent=text;fields.append(p);return p;
  }
  function node(tag,text,parent){const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;}
    function openDialog(launch,title,build){
      const dialog=node("dialog","",launch.closest("#eventBoard"));
      dialog.className="event-dialog";
      dialog.setAttribute("aria-labelledby","event-dialog-title");
      node("h3",title,dialog).id="event-dialog-title";
      build(dialog);
      const cancel=node("button","Cancel",dialog.querySelector("form"));
      dialog.querySelector('[type="submit"]')?.after(cancel);
      cancel.type="button";
      cancel.className="secondary-btn";
      cancel.onclick=()=>dialog.close();
      dialog.oncancel=event=>{if(dialog.dataset.busy)event.preventDefault();};
      function outside(event){
        const rect=dialog.getBoundingClientRect();
        return event.target===dialog && (event.clientX<rect.left || event.clientX>rect.right ||
          event.clientY<rect.top || event.clientY>rect.bottom);
      }
      let startedOutside=false;
      dialog.onpointerdown=event=>{startedOutside=outside(event);};
      dialog.onclick=event=>{if(!dialog.dataset.busy && startedOutside && outside(event))dialog.close();};
      dialog.onclose=()=>{dialog.remove();launch.focus();};
      dialog.showModal();
    }
  function events(data,assets,selected) {
    const board=document.createElement("div");board.id="eventBoard";workspace.append(board);

    node("h3","Calendar suffixes",board);
    node("p","(R) imports an event as a recruitment draft. (D) is reserved for Discord. (R) (D) includes both markers. Unmarked events stay off the recruitment calendar.",board);
    node("p",data.sync?.last_success?"Last calendar import: "+data.sync.last_success+" UTC":"Waiting for the first calendar sync.",board);
    const now=new Date();
    const day=new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
    const time=new Intl.DateTimeFormat("en-GB",{timeZone:"America/New_York",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(now);
    function past(e){const last=e.endDate||e.date;return last<day || (last===day && e.end && e.end<=time);}
    function editor(details,row){
      const edit=document.createElement("form");details.append(edit);
      function showError(error){
        const message=edit.querySelector('[role="alert"]')||node("p","",edit);
        message.setAttribute("role","alert");
        message.textContent=error.message;
      }
      const inputs={};
      for(const [k,label,type] of [["name","Title","text"],["date","Date","date"],["endDate","End date (if different)","date"],["start","Start time","time"],["end","End time","time"],["location","Location","text"],["description","Description","textarea"],["link","Optional event link","url"]]){
        inputs[k]=field(label,type,row[k],null,edit);inputs[k].required=["name","date"].includes(k);
      }
      if(row.calendar_source){
        const source=JSON.parse(row.calendar_source);
        const reset=node("button","Use current calendar details",edit);reset.type="button";
        reset.onclick=()=>{for(const k of Object.keys(source))if(inputs[k])inputs[k].value=source[k];};
      }
      inputs.status=field("Publication status","",row.status,["draft","published","archived"].map(k=>[k,k]),edit);
      if(row.calendar_active===0){inputs.status.querySelector('[value="published"]').disabled=true;node("p","Withdrawn from the calendar.",edit);}
      inputs.image=field("Public event photo","",row.image||"",[["","Chapter logo"],...assets.map(a=>[a.path,a.path.split("/").pop()])],edit);
      const showPast=field("Show in past events","checkbox",row.showPast,null,edit);
      const submit=node("button","Save changes",edit);submit.type="submit";submit.className="primary-btn";
      edit.onsubmit=async event=>{
        event.preventDefault();submit.disabled=true;
        const body={id:row.id,revision:row.revision,showPast:Number(showPast.checked)};
        for(const [key,input] of Object.entries(inputs))body[key]=input.value;
        try{await api("/api/admin/recruitment/events",{method:"PUT",body:JSON.stringify(body)});await load(row.id,"Changes saved.");}
        catch(error){showError(error);}finally{submit.disabled=false;}
      };
      if(row.revision){
        const del=node("button","Delete event permanently",edit);del.type="button";del.className="danger-btn";
        del.onclick=async()=>{
          if(!confirm('Permanently delete "'+row.name+'"? Calendar sync will not reimport this occurrence.'))return;
          del.disabled=true;
          try{await api("/api/admin/recruitment/delete-event",{method:"PUT",body:JSON.stringify({id:row.id,revision:row.revision})});await load(null,"Event deleted.");}
          catch(error){showError(error);}finally{del.disabled=false;}
        };
      }
    }
    function addEventCard(grid) {
      const launch=node("button","",grid);
      launch.type="button";
      launch.className="add-event-card";
      launch.setAttribute("aria-haspopup","dialog");
      node("span","+",launch).setAttribute("aria-hidden","true");
      node("strong","Add Event",launch);
      launch.onclick=()=>openEditor(launch,{id:crypto.randomUUID(),revision:0,status:"draft"});
    }
    function openEditor(launch,row){
      openDialog(launch,row.revision?"Edit event":"Add Event",dialog=>editor(dialog,row));
    }
    const sorted=[...data.events].sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start)||a.name.localeCompare(b.name));
    for(const [heading,rows] of [["Upcoming events",sorted.filter(e=>!past(e))],["Past events",sorted.filter(past).reverse()]]){
      node("h3",heading,board);const grid=node("div","",board);grid.className="recruit-event-grid";
      if(heading==="Upcoming events")addEventCard(grid);
      else if(!rows.length)node("p","No "+heading.toLowerCase()+".",grid);
      for(const row of rows){
        const card=node("article","",grid);
        const image=node("img","",card);image.src="/assets/admin-icons/recruitment-event.webp";image.alt="";
        node("h4",row.name,card);
        node("p",row.date+(row.endDate?" – "+row.endDate:"")+" · "+(row.start?(row.start+(row.end?" – "+row.end:"")+" ET"):"All day"),card);
        const launch=node("button","Edit event · "+row.status,card);
        launch.type="button";
        launch.className="secondary-btn";
        launch.setAttribute("aria-haspopup","dialog");
        launch.onclick=()=>openEditor(launch,row);
      }
    }
  }
  function brothers(data){
    const board=node("div","",workspace);board.id="eventBoard";
    const orderPanel=document.createElement("details"),summary=document.createElement("summary");
    summary.textContent="Officer position order";orderPanel.append(summary);board.prepend(orderPanel);
    const label=document.createElement("label");label.textContent="Positions, highest priority first (one per line)";
    const order=document.createElement("textarea");order.rows=9;order.value=data.positions.join("\n");
    label.append(order);orderPanel.append(label);
    const orderButton=document.createElement("button");orderButton.type="button";orderButton.className="secondary-btn";orderButton.textContent="Save position order";orderPanel.append(orderButton);
    orderButton.onclick=async()=>{
      const positions=order.value.split("\n").map(p=>p.trim()).filter(Boolean);
      orderButton.disabled=true;
      try{
        await api("/api/admin/recruitment/position-order",{method:"PUT",body:JSON.stringify({positions,revision:data.orderRevision})});
        data.positions=positions;data.orderRevision++;
        sortCards();
        notice.textContent="Position order saved.";
      }catch(error){notice.textContent=error.message;}finally{orderButton.disabled=false;}
    };
    const chosen=new Set();
    const review=node("button","Remove selected (0)",board);
    review.className="secondary-btn";review.disabled=true;
    const grid=node("div","",board);grid.className="recruit-event-grid brother-grid";
    const add=node("button","",grid);add.className="add-event-card";
    add.setAttribute("aria-haspopup","dialog");
    node("span","+",add).setAttribute("aria-hidden","true");node("strong","Add Brother",add);
    add.onclick=()=>openDialog(add,"Add Brother",dialog=>brotherEditor(dialog,data,{id:crypto.randomUUID(),revision:0,published:1}));
    const cards=new Map();
    function sortCards(){
      // Match D1 lower(trim(position)), which folds ASCII letters and trims spaces.
      const key=value=>String(value??"").replace(/^ +| +$/g,"").replace(/[A-Z]/g,ch=>ch.toLowerCase());
      const ranks=new Map(data.positions.map((position,index)=>[key(position),index]));
      function rank(person){
        const position=key(person.position);
        if(!position)return ranks.size+1;
        return ranks.get(position)??ranks.size;
      }
      // The API returns the roster in sort_order, id order within each active roster.
      const sorted=[...data.brothers].sort((a,b)=>rank(a)-rank(b));
      for(const person of sorted)grid.append(cards.get(person));
    }
    for(const person of data.brothers){
      const card=node("article","",grid);
      cards.set(person,card);
      const pick=node("input","",card);pick.type="checkbox";pick.className="brother-select";
      pick.setAttribute("aria-label","Select "+person.name);
      pick.onchange=()=>{
        if(pick.checked)chosen.add(person);else chosen.delete(person);
        review.textContent="Remove selected ("+chosen.size+")";review.disabled=!chosen.size;
      };
      const photo=node("img","",card);photo.alt="";
      const fallback="/assets/admin-icons/recruitment-event.png";
      photo.onerror=()=>{photo.onerror=null;photo.src=fallback;};
      photo.src=person.portrait && person.published
        ? window.TCZK_ADMIN_API+"/api/public/recruitment/brothers/"+encodeURIComponent(person.id)+"/photo?v="+encodeURIComponent(person.portrait)
        : fallback;
      node("h4",person.name,card);node("p",person.position||"Brother",card);
      if(!person.published)node("small","Hidden from public roster",card);
      const edit=node("button","Edit Brother",card);edit.className="secondary-btn";
      edit.setAttribute("aria-haspopup","dialog");
      edit.onclick=()=>openDialog(edit,"Edit Brother",dialog=>brotherEditor(dialog,data,person));
    }
    sortCards();
    review.onclick=()=>openDialog(review,"Remove selected brothers",dialog=>{
      const form=node("form","",dialog),people=[...chosen];
      node("p","Permanently remove these profiles from the admin and public rosters? This cannot be undone.",form);
      const list=node("ul","",form);for(const person of people)node("li",person.name,list);
      const phrase="REMOVE "+people.length;
      const confirmation=field("Type "+phrase+" to confirm","text","",null,form);
      const submit=node("button","Permanently remove "+people.length,form);
      submit.type="submit";submit.className="danger-btn";submit.disabled=true;
      confirmation.oninput=()=>{submit.disabled=confirmation.value!==phrase;};
      form.onsubmit=async event=>{
        event.preventDefault();
        if(dialog.dataset.busy || confirmation.value!==phrase)return;
        dialog.dataset.busy="true";
        for(const control of form.elements)control.disabled=true;
        let count=0;
        try{
          for(const person of people){
            await api("/api/admin/recruitment/alumni",{method:"PUT",body:JSON.stringify({id:person.id,revision:person.revision,alumni:1,confirmedName:person.name})});
            count++;
          }
          await load(null,"Removed "+count+" selected profiles.");
        }catch(err){
          await load(null,"Removal stopped. Confirmed removals: "+count+" of "+people.length+". "+err.message+" Review the refreshed roster before retrying.");
        }
      };
    });
  }
  function brotherEditor(dialog,data,profile){
    const fields=node("form","",dialog);
    const error=node("p","",fields);error.setAttribute("role","alert");
    const inputs={};
    for(const [key,label] of [["name","Name"],["major","Major"],["gradYear","Graduation year"],["position","Position"]]) {
      inputs[key]=field(label,"text",profile[key],null,fields);inputs[key].maxLength=200;
    }
    inputs.name.required=true;
    const suggestions=document.createElement("datalist");suggestions.id="officer-position-list";
    const refreshSuggestions=()=>suggestions.replaceChildren(...data.positions.map(name=>new Option(name)));
    refreshSuggestions();fields.append(suggestions);inputs.position.setAttribute("list",suggestions.id);
    const visible=field("Show on Meet the Brothers","checkbox",profile.published,null,fields);
    visible.disabled=Boolean(profile.alumni);
    if(profile.revision){
      const statusButton=document.createElement("button");statusButton.type="button";statusButton.className="secondary-btn";
      statusButton.textContent="Mark as alumni";
      fields.append(statusButton);
      statusButton.onclick=async()=>{
        const action="permanently remove this alumni profile from the admin and public rosters";
        const name=window.prompt("Type "+profile.name+" to "+action+".");
        if(name===null)return;
        if(name.trim()!==profile.name){error.textContent="The name did not match. Membership status was unchanged.";return;}
        statusButton.disabled=true;
        try{
          await api("/api/admin/recruitment/alumni",{method:"PUT",body:JSON.stringify({id:profile.id,revision:profile.revision,alumni:profile.alumni?0:1,confirmedName:name})});
          await load(null,"Alumni profile removed.");
        }catch(error){error.textContent=error.message;}finally{statusButton.disabled=false;}
      };
    }
    const upload=field("Portrait (JPEG, PNG or WebP, up to 5 MB)","file","",null,fields);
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
    const remove=profile.portrait?field("Remove current portrait","checkbox",false,null,fields):null;
    const submit=node("button","Save changes",fields);submit.type="submit";submit.className="primary-btn";
    fields.onsubmit=async event=>{
      event.preventDefault();submit.disabled=true;
      const body=new FormData();
      for(const [key,input] of Object.entries(inputs))body.set(key,input.value);
      body.set("id",profile.id);body.set("revision",profile.revision);
      body.set("published",visible.checked?"1":"0");
      if(upload.files[0])body.set("photo",upload.files[0]);
      if(remove?.checked)body.set("removePhoto","1");
      try{
        await api("/api/admin/recruitment/brothers",{method:"PUT",body});
        await load(null,"Changes saved.");
      }catch(err){error.textContent=err.message;}finally{submit.disabled=false;}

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
    workspace.hidden=true;document.querySelector("#eventBoard")?.remove();form.hidden=tab!=="contacts";notice.textContent="Loading…";fields.replaceChildren();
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

