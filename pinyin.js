'use strict';
// Offline readings for public names (ICU Han-Latin, with organ-specific readings).
const Pinyin = (() => {
  const reading=new Map(),cache=new Map();
  const groups=`
an:黯 ba:巴 bai:百 ban:扳拌板 bang:膀 bao:宝暴爆 bei:背 bi:臂避鼻 bian:变弁编蝙 biao:鳔 bing:冰
bu:不补 cai:彩才 can:残 cang:沧 cao:槽草 ce:测 chang:厂常肠长 chao:巢 che:车 chen:陈 cheng:成程
chi:斥池翅赤 chong:冲虫 chu:出触 chuan:传 chuang:创 ci:刺磁 da:大 dai:代带袋 dan:弹淡胆 dao:盗道
de:德的 deng:灯 dian:电 diao:凋貂 dong:冻动 dou:斗豆 du:度毒独肚蠹 duan:断端 dun:顿 duo:多夺 e:恶颚鹅
er:耳 fa:伐发法 fan:反翻 fang:放方防 fei:废绯肺飞 fen:分粉 feng:丰封峰风 fu:复妇孵肤腐腹蝠附 gan:肝 gao:高
ge:格革骼 gong:共工攻 gou:狗 gu:古固骨鼓 gua:瓜 guan:冠官管罐观 guang:光 gui:傀瑰龟 gun:滚 guo:果过
hai:害海骸 han:寒 hao:耗 he:合核河鹤 hong:红虹 hou:喉 hu:呼护狐瑚胡鹕 hua:化花 huai:徊 huan:唤浣环
huang:黄 hui:喙恢惠汇 hun:浑魂 huo:活火获货 ji:几击寄急机极棘积继肌脊计鸡 jia:加甲 jian:健坚尖监腱 jiang:将浆
jiao:搅胶脚角 jie:劫接界竭结节解 jin:浸筋紧金锦 jing:晶经茎 jiu:酒 ju:剧巨聚锯 jue:觉 kai:开 kang:康抗
ke:克可壳 ken:肯 kong:空 kou:口 kuang:矿 kui:葵 kun:昆 la:拉 lai:莱 lan:婪烂缆阑 lang:狼 lei:儡肋
leng:冷 li:利力狸鲤 lian:怜炼 liang:量 lie:冽烈 lin:凛鳞 ling:灵零 liu:溜瘤硫 long:笼龙 lou:漏
lu:炉路颅鹿 lue:掠 lun:轮 lv:滤率 ma:马 man:满 mang:盲 mao:帽猫 mei:玫美莓 meng:梦 mi:秘米蜜 mian:绵面
mie:灭 min:悯 ming:冥命明溟 mo:末模膜魔 mu:姆木母 nai:耐 nan:南 nang:囊 nao:脑 neng:能 niao:鸟
niu:扭牛 pa:爬 pai:徘排 pen:盆 pi:啤皮脾 pian:片 piao:瓢 pin:品 ping:瓶 po:破 pu:蹼 qi:企器奇弃气汽鳍
qian:潜钳 qiang:墙腔 qiao:桥锹 qing:擎蜻轻青 qiu:犰球 qu:取驱 que:雀 ran:燃 rao:饶 re:热 ren:刃
ri:日 rong:容熔绒融 rou:肉 ru:乳入蠕 sai:塞鳃 san:伞 sha:沙砂 shan:山珊闪 shang:上伤 she:射舌 shen:神肾
sheng:生 shi:史嗜噬尸石蚀视适食 shou:兽守手收首 shu:书属术输鼠 shuang:霜 shui:水 si:丝死 song:松送 su:速
suan:酸 sui:碎 sun:损 ta:獭踏 tan:坦探贪 ti:体蹄鹈 tian:天甜 tiao:跳 tie:铁 ting:蜓 tong:统铜
tou:头透 tu:兔土 tui:腿退 tun:豚 tuo:驼鸵 wa:蛙 wai:外 wan:腕 wang:王 wei:卫味尾未猬维胃 wen:温 wo:蜗
wu:巫武物鹉 xi:吸息析系西 xia:下 xian:先纤线腺 xiang:向象 xiao:小效消 xie:协械谢 xin:心新 xing:型幸性星行醒
xiong:熊胸 xiu:修 xu:蓄须 xue:学穴血雪 xun:循 ya:压牙 yan:岩焰眼魇 yang:养羊 yao:耀药 ye:叶液野
yi:一异易溢翼胰议遗 yin:引 ying:应影樱盈英营鹦鹰 yong:永泳用 you:幼幽游疣 yu:于御愈狱狳鱼 yuan:元渊源螈远 yun:运
zai:灾 zang:脏 zao:造 zha:炸 zhang:章 zhe:者 zhen:真 zheng:蒸 zhi:之指智治痔知置致蛭蜘质 zhong:肿钟
zhou:咒胄轴 zhu:主柱注猪竹蛛 zhua:爪 zhuan:转 zhuang:装 zhui:椎 zhuo:浊灼 zi:渍紫自 zu:组
zuo:作
  `;
  for(const pair of groups.trim().split(/\s+/)){
    const [py,chars]=pair.split(':');for(const ch of chars)reading.set(ch,py);
  }
  const clean=s=>s.normalize('NFKC').toLowerCase().normalize('NFD').replace(/u\u0308/g,'v').replace(/[\u0300-\u036f\s'’·-]/g,'');
  function keys(name){
    if(!cache.has(name)){
      const words=[...name].map(c=>reading.get(c)||(/[a-z0-9]/i.test(c)?c.toLowerCase():'')).filter(Boolean);
      const full=words.join(''),short=words.map(w=>w[0]).join('');
      const values=[full,short];
      if(name.includes('爪'))values.push(full.replaceAll('zhua','zhao'));
      if(full.includes('lv'))values.push(full.replaceAll('lv','lu'));
      if(name.includes('肋'))values.push(full.replaceAll('lei','le'));
      if(name==='丰饶之角')values.push('山羊角','shanyangjiao','syj');
      cache.set(name,values);
    }
    return cache.get(name);
  }
  function matches(name,q){
    if(!name||!q)return false;
    const term=clean(q);if(!term)return false;
    return keys(name).some(k=>k.includes(term));
  }
  return {matches};
})();
