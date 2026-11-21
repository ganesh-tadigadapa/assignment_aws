# Student Assignment Submission System (AWS)

This started as a cloud computing assignment. I wanted to do more than put one server on EC2, so I used it to learn how the usual AWS pieces fit together: a load balancer in front of an Auto Scaling group, a managed database on RDS, file storage on S3 and a Lambda that reacts to uploads.

The app itself is simple. Students register, log in and upload assignments for a subject. Faculty log in and see every submission.

## How it's set up

```
            Student / Faculty
                    |
       Application Load Balancer
                    |
     Auto Scaling group (EC2, 2 to 6)
       |                         |
   RDS database            S3 bucket (private)
                                 |
                       Lambda on upload -> SES email

   CloudWatch alarms on EC2 CPU and RDS
   all inside a VPC, EC2 uses an IAM role for S3
```

Everything AWS-side is in the repo, either as a CloudFormation template or as CLI commands in `deployment/deploy.sh`:

- **VPC** (`aws/vpc/`): two public and two private subnets, an internet gateway, and security groups for EC2 and the database.
- **Load balancer + Auto Scaling** (`aws/scaling/`): an ALB, a launch template (t3.micro, Amazon Linux 2) whose user data installs Node 18 and starts the backend, and an Auto Scaling group with min 2, max 6, ELB health checks and target tracking on CPU. There are also CloudWatch alarms for high (>70%) and low (<25%) CPU.
- **S3**: the bucket is created with default encryption and public access blocked. The backend uploads files with a private ACL.
- **IAM** (`aws/iam/`): an EC2 role that can read and write objects in the bucket and write CloudWatch logs.
- **RDS**: `deploy.sh` creates a MySQL instance. `aws/rds/` has a separate template for a PostgreSQL instance in the private subnets (Multi-AZ, encrypted, with CloudWatch alarms for CPU, memory and storage).
- **Lambda** (`aws/lambda/`): triggered when an object lands in the bucket. It looks up the submission in the database and emails the student a confirmation through SES.

## The backend

Node.js with Express. Passwords are hashed with bcrypt, sessions use JWT, and uploads go through Multer (10 MB limit). The frontend is plain HTML, Bootstrap 5 and JavaScript using `fetch`.

There are three versions of the server in `backend/`, because the project moved around while I was building it:

- `server.js`: the original version. MySQL for the database and real uploads to S3.
- `server-prisma.js`: the later version, using PostgreSQL through Prisma (`backend/prisma/schema.prisma`). It saves submissions to the database but doesn't upload the file to S3 yet, it just records the file name.
- `server-local.js`: keeps everything in memory, so I could test the frontend without any database.

All three expose the same API:

| Method | Endpoint | What it does | Auth |
|---|---|---|---|
| POST | `/register` | create an account (student or faculty) | none |
| POST | `/login` | log in, returns a JWT | none |
| POST | `/upload` | upload an assignment | JWT |
| GET | `/student/submissions` | your own submissions | JWT |
| GET | `/faculty/submissions` | all submissions | JWT, faculty only |
| GET | `/health` | health check (used by the load balancer) | none |

## Deploying to AWS

You need the AWS CLI configured and Node 18+. `deployment/deploy.sh` runs the whole thing in order (VPC, S3, RDS, IAM, scaling, Lambda), then points the frontend at the load balancer and writes `backend/.env`. `deployment/cleanup.sh` tears it down.

If you'd rather do it step by step:

```bash
# 1. network
aws cloudformation deploy --stack-name assignment-vpc \
  --template-file aws/vpc/vpc-configuration.yaml \
  --parameter-overrides Environment=production --capabilities CAPABILITY_IAM

# 2. S3 bucket, with encryption on
aws s3 mb s3://<your-bucket>
aws s3api put-bucket-encryption --bucket <your-bucket> \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'

# 3. database (MySQL here; aws/rds/postgresql-setup.yaml is the Postgres option)
aws rds create-db-instance --db-instance-identifier assignment-db \
  --db-instance-class db.t3.micro --engine mysql --allocated-storage 20 \
  --master-username admin --master-user-password <password> \
  --vpc-security-group-ids <rds-sg> --db-subnet-group-name default

# 4. IAM role for the EC2 instances
aws iam create-role --role-name assignment-ec2-role \
  --assume-role-policy-document file://aws/iam/ec2-instance-role.json
aws iam put-role-policy --role-name assignment-ec2-role --policy-name S3RDSAccess \
  --policy-document file://aws/iam/ec2-s3-policy.json

# 5. load balancer + auto scaling
aws cloudformation deploy --stack-name assignment-scaling \
  --template-file aws/scaling/load-balancer-auto-scaling.yaml \
  --parameter-overrides Environment=production VPCId=<vpc> \
    PublicSubnet1Id=<subnet> PublicSubnet2Id=<subnet> EC2SecurityGroupId=<sg> \
  --capabilities CAPABILITY_IAM

# 6. upload notification lambda
#    (the template has !Ref RDSHost / DBUser / DBPassword placeholders that
#     deploy.sh replaces with real values first, so do the same by hand)
aws cloudformation deploy --stack-name assignment-lambda \
  --template-file aws/lambda/upload-notification.yaml \
  --parameter-overrides Environment=production --capabilities CAPABILITY_IAM
```

Then copy `backend/.env.example` to `backend/.env` and fill in the bucket name, database endpoint and a JWT secret. The site is served at the load balancer's DNS name.

## Running it locally

The Postgres version is the easiest to run locally since there's a `docker-compose.yml` for the database (and pgAdmin on port 5050):

```bash
docker-compose up -d
cd backend
npm install
cp .env.local .env        # points at the local Postgres
npx prisma migrate dev    # creates the tables
node server-prisma.js     # API on http://localhost:3000
```

Or skip the database completely with `node server-local.js`.

`js/script.js` has `API_BASE_URL` set to the load balancer address I deployed to, so change it to `http://localhost:3000` and open `index.html` in the browser.

More notes on the Postgres setup are in `docs/postgresql-setup.md`.

## Things I'd still fix

- The database story is split: `server.js`, `deploy.sh` and the Lambda use MySQL, while the Prisma server and the RDS template use PostgreSQL. I'd pick one (probably Postgres) and finish moving everything over, including real S3 uploads in `server-prisma.js`.
- `server.js` uses `mysql2`, which isn't in `package.json`, so it needs `npm install mysql2` first.
- The Lambda template declares the function as `AWS::Function` instead of `AWS::Lambda::Function`, and its inline code requires `mysql2`, which isn't available in an inline Lambda. Both need fixing before that stack will deploy and run.
- The EC2 security group allows SSH and port 3000 from anywhere. Fine for a class project, not for anything real.
