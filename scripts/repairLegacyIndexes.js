require('dotenv').config();
const mongoose=require('mongoose');
const connect=require('../config/db');

(async()=>{
  try{
    await connect();
    const db=mongoose.connection.db;
    const databaseName=db.databaseName;
    const exists=await db.listCollections({name:'users'},{nameOnly:true}).hasNext();
    if(!exists){console.log(`No users collection in ${databaseName}; nothing to repair.`);return;}
    const collection=db.collection('users');
    const indexes=await collection.indexes();
    const stale=indexes.find(index=>index.name==='username_1');
    if(!stale){console.log(`No legacy username_1 index in ${databaseName}.users.`);return;}
    if(stale.key?.username!==1||Object.keys(stale.key).length!==1)throw new Error('username_1 exists with an unexpected key definition; refusing to drop it.');
    await collection.dropIndex('username_1');
    console.log(`Removed obsolete username_1 index from ${databaseName}.users. User documents were preserved.`);
  }catch(error){console.error(error.message);process.exitCode=1;}
  finally{await mongoose.disconnect();}
})();
