<script setup>
import { ref,computed,nextTick } from 'vue'
import { ChevronDown,Search } from 'lucide-vue-next'
const props=defineProps({label:String,modelValue:String,items:Array})
const emit=defineEmits(['update:modelValue'])
const open=ref(false), q=ref(''), search=ref(), trigger=ref()
const list=computed(()=>props.items.filter(v=>v.toLowerCase().includes(q.value.trim().toLowerCase())))
async function toggle(){
  open.value=!open.value
  q.value=''
  await nextTick()
  if(open.value) search.value.focus()
}
function close(){open.value=false; trigger.value.focus()}
function choose(v){if(v){emit('update:modelValue',v);close()}}
</script>
<template>
  <div class="pick" @focusout="!$event.currentTarget.contains($event.relatedTarget) && (open=false)" @keydown.esc="close">
    {{ label }}
    <button ref="trigger" type="button" :aria-label="label+' '+modelValue" :aria-expanded="open" @click="toggle">{{ modelValue }} <ChevronDown :size="16"/></button>
    <div v-if="open" class="options">
      <label><Search :size="16"/><input ref="search" v-model="q" placeholder="Cari data" :aria-label="'Cari '+label" @keydown.enter.prevent="choose(list[0])"></label>
      <button v-for="v in list" :key="v" type="button" :class="{active:v===modelValue}" @mousedown.prevent @click="choose(v)">{{ v }}</button>
      <p v-if="!list.length">Tidak ditemukan</p>
    </div>
  </div>
</template>
<style scoped>
.pick{position:relative;min-width:0}.pick button{display:flex;justify-content:space-between;align-items:center;gap:6px;width:100%;font:inherit;text-align:left;background:white;color:#183541;border:1px solid #ccd9df;border-radius:8px;min-height:43px;padding:8px 11px;cursor:pointer;margin-top:7px}
.pick svg{flex:none}.options{position:absolute;top:calc(100% + 5px);left:0;right:0;background:white;z-index:12;box-shadow:0 6px 22px #13354825;border-radius:9px;max-height:270px;overflow:auto}
.options label{position:sticky;top:0;background:white;display:flex;align-items:center;padding:10px;gap:8px;border-bottom:1px solid #dde5ea}.options input{min-width:0;width:100%;border:0;font:inherit;padding:4px}
.options button{margin:0;border:0;border-radius:0}.options button:hover{background:#e4f7f5}.options .active{background:#007f78;color:white}.options p{padding:12px}
</style>
