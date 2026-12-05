module.exports=(res,data,message='OK',status=200)=>res.status(status).json({success:true,message,data});
