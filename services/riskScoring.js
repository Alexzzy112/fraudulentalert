function classify(score){return score>=80?'critical':score>=60?'high':score>=30?'medium':'low';}
function scoreRules(triggered){return Math.min(100,triggered.reduce((n,r)=>n+r.points,0));}
module.exports={classify,scoreRules};
