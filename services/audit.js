const {AuditLog}=require('../models');
module.exports=async(user,action,description='',metadata={})=>AuditLog.create({user:user?._id,action,description,metadata});
