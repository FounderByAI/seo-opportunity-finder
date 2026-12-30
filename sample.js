/* Fictional coffee guide. Each daily series sums to its row totals. */
const Sample = (() => {
  const articles = [
    ['/guides/coffee-grind-size','coffee grind size for french press',320,39200,11.4,286,12.1],
    ['/guides/pour-over-ratio','pour over coffee ratio',890,43100,3.2,866,3.3],
    ['/best-coffee-scales','best coffee scale',410,29500,12.7,663,7.8],
    ['/cold-brew-guide','how to make cold brew coffee',550,27400,5.9,478,6.2],
    ['/recipes/cold-brew','how to make cold brew coffee',180,12450,9.3,219,8.7],
    ['/grinders/manual','manual coffee grinder',610,23200,4.7,504,5.9],
    ['/learn/espresso','espresso brewing time',390,17560,7.3,325,8.2],
    ['/recipes/iced-latte','iced latte at home',210,10400,10.5,184,11.3],
    ['/gear/burr-grinders','burr grinder guide',235,12200,8.8,341,6.1],
    ['/guides/moka-pot','moka pot instructions',515,19230,4.1,423,4.8],
    ['/recipes/cortado','cortado recipe',183,8300,11.5,160,12.8],
    ['/beans/light-roast','best light roast beans',583,21350,3.8,432,5.2],
    ['/water-temperature','coffee water temperature',583,19320,5.4,494,4.9],
    ['/learn/caffeine','caffeine in a double espresso',893,29250,6.2,825,6.5],
    ['/recipes/mocha','mocha recipe',163,7640,12.3,288,9.1],
    ['/guides/milk-foam','how to froth milk',367,12900,4.6,277,5.6],
    ['/grinders/maintenance','clean a coffee grinder',437,13640,7.4,367,7.6],
    ['/gear/kettles','gooseneck kettle',740,21650,3.3,753,3.4],
    ['/french-press','french press brewing time',921,25300,3.8,761,4.5],
    ['/recipes/flat-white','how to make a flat white',574,13300,2.4,512,2.7],
    ['/guides/home-espresso','espresso brewing time',105,3300,11.2,99,10.3],
    ['/recipes/americano','iced americano',402,11410,9.2,290,9.4],
    ['/filters/paper','paper filters for coffee',118,4360,12.4,98,12.4],
    ['/guides/storage','how to store coffee beans',1980,32340,2.2,1260,3.2]
  ];
  const weights = [402,425,421,453,471,451,427,421,410,448,424,439,428,455,443,471,474,502,486,510,504,528,552,528,487,464,496,489];
  function distribute(total, shares) {
    const sum = shares.reduce((a,b)=>a+b,0);
    let cumulative=0, allocated=0;
    return shares.map(n=>{
      cumulative+=n;
      const next=Math.round(cumulative*total/sum);
      const part=next-allocated;
      allocated=next;
      return part;
    });
  }
  function period(earlier) {
    const data = [];
    const start = Date.UTC(2026,earlier?3:4,earlier?3:1);
    for (const [page,query,clicks,impressions,position,lastClicks,lastPosition] of articles) {
      const curve = weights.map((v,i)=>earlier ? v*.7+weights[(i+2)%28]*.3 : v);
      const dailyClicks = distribute(earlier?lastClicks:clicks,curve);
      const dailyImpressions = distribute(earlier?Math.round(impressions*.91):impressions,curve.map((v,i)=>v*.62+weights[(i+5)%28]*.38));
      for (let d=0; d<28; d++) {
        data.push({
          date:new Date(start+d*86400000).toISOString().slice(0,10), page:'https://coffee.example'+page, query,
          clicks:dailyClicks[d],impressions:dailyImpressions[d],position:earlier?lastPosition:position
        });
      }
    }
    return data;
  }
  return () => ({kind:'pair',name:'coffee.example', rows:period(false), previous:period(true), skipped:0});
})();
if (typeof module !== 'undefined') module.exports = Sample;
