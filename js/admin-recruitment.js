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
  function images(data,selected) {
    const row=data.slots.find(x=>x.slot===selected)||data.slots[0];
    const display=key=>key.replace(/[-_]/g," ").replace(/\.[^.]+$/,"");
    function gallery(title,items,selectedKey,onSelect) {
      const heading=document.createElement("h3");heading.textContent=title;fields.append(heading);
      const search=field("Search "+title.toLowerCase(),"search","");
      const grid=document.createElement("div");grid.className="recruitment-photo-grid";fields.append(grid);
      const empty=note("No matching photos.");empty.hidden=true;
      for(const item of items) {
        const button=document.createElement("button");button.type="button";
        button.className="photo-tile";button.setAttribute("aria-pressed",String(item.key===selectedKey));
        const thumb=document.createElement("img");thumb.src="https://join.tczk.org"+encodeURI(item.path);thumb.alt="";thumb.loading="lazy";
        const name=document.createElement("span");name.textContent=item.label;
        button.append(thumb,name);grid.append(button);
        button.onclick=()=>{
          for(const tile of grid.children)tile.setAttribute("aria-pressed",String(tile===button));
          onSelect(item.key);
        };
      }
      search.oninput=()=>{
        const query=search.value.trim().toLowerCase();
        for(const tile of grid.children)tile.hidden=!tile.textContent.toLowerCase().includes(query);
        empty.hidden=Array.from(grid.children).some(tile=>!tile.hidden);
      };
    }
    gallery("Placements",data.slots.map(s=>({key:s.slot,path:s.path,label:display(s.slot)})),row.slot,key=>{
      fields.replaceChildren();images(data,key);
      fields.querySelector("[data-placement-title]").focus();
    });
    const title=document.createElement("h3");title.dataset.placementTitle="";title.tabIndex=-1;
    title.textContent="Edit "+display(row.slot);fields.append(title);
    let selectedPath=row.path;
    gallery("Photo library",data.assets.map(a=>({key:a.path,path:a.path,label:display(a.path.split("/").pop())})),selectedPath,key=>{
      selectedPath=key;update();
    });
    const preview=document.createElement("img");preview.alt="Selected recruitment image preview";fields.append(preview);
    const placementLink=document.createElement("a");
    placementLink.textContent="Preview this placement on the recruitment page";
    placementLink.target="_blank";placementLink.rel="noopener";fields.append(placementLink);
    const update=()=>{
      preview.src="https://join.tczk.org"+encodeURI(selectedPath);
      const page=row.slot.split("-")[0];
      const url=new URL(page==="home"?"/":"/"+page+"/","https://join.tczk.org");
      url.hash=new URLSearchParams({previewSlot:row.slot,image:selectedPath}).toString();
      placementLink.href=url.href;
    };update();
    const alt=field("Alt text","text",row.alt);
    alt.disabled=Boolean(row.decorative);alt.required=!alt.disabled;
    save=()=>({slot:row.slot,path:selectedPath,alt:alt.value,revision:row.revision});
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
    const choice=field("Brother profile","",selected||"",[["","Add brother"],...data.brothers.map(p=>[p.id,p.name+(p.published?"":" (hidden)")])]);
    choice.onchange=()=>{fields.replaceChildren();brothers(data,choice.value);};
    const inputs={};
    for(const [key,label] of [["name","Name"],["major","Major"],["gradYear","Graduation year"],["position","Position"]]) {
      inputs[key]=field(label,"text",profile[key]);inputs[key].maxLength=200;
    }
    inputs.name.required=true;
    const visible=field("Show on Meet the Brothers","checkbox",profile.published);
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
  function section(){return ["events","contacts","brothers"].includes(location.hash.slice(1))?location.hash.slice(1):"images";}
  async function load(selected,message) {
    const stamp=++version, tab=section();
    workspace.hidden=true;notice.textContent="Loading…";fields.replaceChildren();
    document.querySelector("#sectionTitle").textContent="Recruitment · "+tab;
    try {
      const data=await api("/api/admin/recruitment/"+tab);
      const assets=tab==="events"?(await api("/api/admin/recruitment/images")).assets:[];
      if (stamp!==version) return;
      if (tab==="images") images(data,selected);
      if (tab==="events") events(data,assets,selected);
      if (tab==="brothers") brothers(data,selected);
      if (tab==="contacts") contacts(data);
      workspace.hidden=false;notice.textContent=message||"";
    } catch(error){if(stamp===version)notice.textContent=error.message;}
  }
  form.onsubmit=async event=>{
    event.preventDefault();const tab=section(),body=save(),stamp=version;
    const button=form.querySelector("button");button.disabled=true;
    try {
      await api("/api/admin/recruitment/"+tab,{method:"PUT",body:body instanceof FormData?body:JSON.stringify(body)});
      if(stamp===version)await load(body instanceof FormData?body.get("id"):body.slot||body.id,"Changes saved.");
    } catch(error){if(stamp===version)notice.textContent=error.message;}
    finally {button.disabled=false;}
  };
  window.addEventListener("hashchange",()=>load());
  load();
})();

