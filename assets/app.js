(function(){
"use strict";
var saved=null;try{saved=localStorage.getItem("tagscope-theme");}catch(e){}
if(saved)document.documentElement.setAttribute("data-theme",saved);
document.addEventListener("DOMContentLoaded",function(){
  var btn=document.getElementById("theme-btn");
  if(btn)btn.addEventListener("click",function(){
    var cur=document.documentElement.getAttribute("data-theme")==="light"?"dark":"light";
    document.documentElement.setAttribute("data-theme",cur);
    try{localStorage.setItem("tagscope-theme",cur);}catch(e){}
  });
  var burger=document.getElementById("nav-btn"),nav=document.getElementById("main-nav");
  if(burger&&nav)burger.addEventListener("click",function(){
    var open=nav.classList.toggle("open");burger.setAttribute("aria-expanded",open?"true":"false");});
  var search=document.getElementById("tool-search");
  if(search)search.addEventListener("input",function(){
    var q=search.value.toLowerCase();
    document.querySelectorAll("[data-search]").forEach(function(el){
      el.style.display=el.getAttribute("data-search").toLowerCase().indexOf(q)>-1?"":"none";});
  });
  if("IntersectionObserver" in window){
    var io=new IntersectionObserver(function(es){es.forEach(function(e){
      if(e.isIntersecting){e.target.classList.add("in");io.unobserve(e.target);}});},{threshold:.08});
    document.querySelectorAll(".reveal").forEach(function(el){io.observe(el);});
  }else document.querySelectorAll(".reveal").forEach(function(el){el.classList.add("in");});
  var cl=document.getElementById("copy-link");
  if(cl)cl.addEventListener("click",function(){
    if(navigator.clipboard)navigator.clipboard.writeText(location.href);
    cl.textContent="Link copied ✓";setTimeout(function(){cl.textContent="Copy link";},2000);});
});
})();
