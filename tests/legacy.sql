INSERT INTO "User" (id,name,email,password,"updatedAt","verificationToken","resetToken") VALUES ('u1','Owner','legacy@example.invalid','dummy',now(),'old','old'),('u2','Former','former@example.invalid','dummy',now(),null,null);
INSERT INTO "Organization" (id,name,slug,"updatedAt") VALUES ('o','Legacy','legacy',now());
INSERT INTO "OrgMembership" (id,role,"userId","orgId") VALUES ('m','ADMIN','u1','o');
INSERT INTO "Project" (id,name,"orgId","updatedAt") VALUES ('p','Existing','o',now());
INSERT INTO "Column" (id,name,"order","projectId") VALUES ('c','Backlog',0,'p');
INSERT INTO "Task" (id,title,"columnId","projectId","order","assigneeId","updatedAt") VALUES ('x','Keep','c','p',12,'u1',now()),('y','Also keep','c','p',12,'u2',now());
INSERT INTO "OrgInvite" (id,email,token,"orgId","expiresAt") VALUES ('invite','new@example.invalid','legacy','o',now()+interval '1 day');
