# Student Assignment Submission System (AWS)

A full-stack web application built with AWS services where students can register/login and upload assignments, and faculty can view all submissions.

## 🏗️ Architecture Overview

```
User → Load Balancer → EC2 Backend → RDS
↓
S3
↓
CloudWatch
```

## 🚀 Features

### Core Features
- **User Authentication**: Registration and login with role-based access (Student/Faculty)
- **Assignment Upload**: Students can upload assignments with subjects
- **Submission Tracking**: Students view their submissions, faculty view all submissions
- **File Storage**: Secure file storage using AWS S3
- **Real Database**: Persistent data storage using AWS RDS (MySQL)

### Advanced AWS Features
- **Auto Scaling**: Automatic scaling based on CPU utilization
- **Load Balancing**: Application Load Balancer for high availability
- **Email Notifications**: Lambda function sends upload confirmations
- **Monitoring**: CloudWatch alarms and logging
- **Security**: IAM roles, VPC isolation, private S3 buckets

## 📁 Project Structure

```
project_aws/
├── frontend/
│   ├── index.html          # Login page
│   ├── register.html      # Registration page
│   ├── dashboard.html     # Student dashboard
│   ├── faculty.html        # Faculty dashboard
│   ├── upload.html         # Assignment upload
│   ├── css/
│   │   └── style.css       # Custom styling
│   └── js/
│       └── script.js       # Frontend JavaScript
├── backend/
│   ├── package.json        # Node.js dependencies
│   ├── server.js           # Express server
│   └── .env.example        # Environment variables template
├── aws/
│   ├── iam/
│   │   ├── ec2-s3-policy.json
│   │   └── ec2-instance-role.json
│   ├── vpc/
│   │   └── vpc-configuration.yaml
│   ├── scaling/
│   │   └── load-balancer-auto-scaling.yaml
│   └── lambda/
│       └── upload-notification.yaml
└── README.md
```

## 🛠️ Technology Stack

### Frontend
- **HTML5** & **CSS3** (Bootstrap 5)
- **JavaScript** (ES6+)
- **Fetch API** for backend communication

### Backend
- **Node.js** (Express.js)
- **MySQL** (AWS RDS)
- **JWT** for authentication
- **Multer** for file uploads
- **AWS SDK** for S3 integration

### AWS Services
- **EC2**: Application servers
- **RDS**: MySQL database
- **S3**: File storage
- **Application Load Balancer**: Traffic distribution
- **Auto Scaling Group**: Automatic scaling
- **Lambda**: Email notifications
- **CloudWatch**: Monitoring and logging
- **IAM**: Security and access management
- **VPC**: Network isolation

## 🚀 Deployment Instructions

### Prerequisites
- AWS CLI installed and configured
- Node.js 18+ installed
- AWS account with appropriate permissions

### Step 1: Set up VPC and Networking
```bash
aws cloudformation create-stack \
  --stack-name assignment-vpc \
  --template-body file://aws/vpc/vpc-configuration.yaml \
  --parameters ParameterKey=Environment,ParameterValue=production \
  --capabilities CAPABILITY_IAM
```

### Step 2: Create S3 Bucket
```bash
aws s3 mb s3://assignment-submissions-bucket
aws s3api put-bucket-encryption \
  --bucket assignment-submissions-bucket \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
```

### Step 3: Set up RDS Database
```bash
aws rds create-db-instance \
  --db-instance-identifier assignment-system-db \
  --db-instance-class db.t3.micro \
  --engine mysql \
  --master-username admin \
  --master-user-password YourSecurePassword123! \
  --allocated-storage 20 \
  --vpc-security-group-ids sg-xxxxxxxxx \
  --db-subnet-group-name default
```

### Step 4: Create IAM Role and Instance Profile
```bash
aws iam create-role --role-name assignment-ec2-role --assume-role-policy-document file://aws/iam/ec2-instance-role.json
aws iam put-role-policy --role-name assignment-ec2-role --policy-name S3RDSAccess --policy-document file://aws/iam/ec2-s3-policy.json
aws iam create-instance-profile --instance-profile-name assignment-ec2-profile
aws iam add-role-to-instance-profile --instance-profile-name assignment-ec2-profile --role-name assignment-ec2-role
```

### Step 5: Deploy Auto Scaling and Load Balancer
```bash
aws cloudformation create-stack \
  --stack-name assignment-scaling \
  --template-body file://aws/scaling/load-balancer-auto-scaling.yaml \
  --parameters \
    ParameterKey=Environment,ParameterValue=production \
    ParameterKey=VPCId,ParameterValue=vpc-xxxxxxxxx \
    ParameterKey=PublicSubnet1Id,ParameterValue=subnet-xxxxxxxxx \
    ParameterKey=PublicSubnet2Id,ParameterValue=subnet-xxxxxxxxx \
    ParameterKey=EC2SecurityGroupId,ParameterValue=sg-xxxxxxxxx \
  --capabilities CAPABILITY_IAM
```

### Step 6: Deploy Lambda for Email Notifications
```bash
aws cloudformation create-stack \
  --stack-name assignment-lambda \
  --template-body file://aws/lambda/upload-notification.yaml \
  --parameters ParameterKey=Environment,ParameterValue=production \
  --capabilities CAPABILITY_IAM
```

### Step 7: Configure Environment Variables
Create `.env` file in backend directory:
```bash
cp backend/.env.example backend/.env
```

Update `.env` with your AWS resources:
```env
AWS_REGION=us-east-1
S3_BUCKET_NAME=assignment-submissions-bucket
DB_HOST=your-rds-endpoint.rds.amazonaws.com
DB_USER=admin
DB_PASSWORD=YourSecurePassword123!
DB_NAME=assignment_system
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
PORT=3000
NODE_ENV=production
```

### Step 8: Test the Application
1. Get the Load Balancer DNS name:
```bash
aws elbv2 describe-load-balancers --names production-assignment-alb --query 'LoadBalancers[0].DNSName'
```

2. Access the application using the Load Balancer DNS name
3. Test registration, login, assignment upload, and faculty dashboard

## 🔧 Configuration Details

### Database Schema

#### Users Table
```sql
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('student', 'faculty') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### Submissions Table
```sql
CREATE TABLE submissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_email VARCHAR(255) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    file_url VARCHAR(500) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_email) REFERENCES users(email) ON DELETE CASCADE
);
```

### API Endpoints

| Method | Endpoint | Description | Authentication |
|--------|----------|-------------|----------------|
| POST | `/register` | User registration | None |
| POST | `/login` | User login | None |
| POST | `/upload` | Upload assignment | JWT Token |
| GET | `/student/submissions` | Get student submissions | JWT Token |
| GET | `/faculty/submissions` | Get all submissions | JWT Token (Faculty) |
| GET | `/health` | Health check | None |

## 🔒 Security Features

- **IAM Roles**: EC2 instances have minimal required permissions
- **VPC Isolation**: Database in private subnets
- **Private S3**: Bucket not publicly accessible
- **JWT Authentication**: Secure token-based authentication
- **Password Hashing**: bcrypt for secure password storage
- **CORS**: Configured for specific origins
- **Input Validation**: Server-side validation for all inputs

## 📊 Monitoring and Scaling

### Auto Scaling Configuration
- **Min Instances**: 2
- **Max Instances**: 6
- **Target CPU**: 60% (scale out), 20% (scale in)
- **Health Checks**: ELB health checks on `/health` endpoint

### CloudWatch Alarms
- High CPU utilization (>70%)
- Low CPU utilization (<25%)
- Application errors via logs

## 💰 Cost Optimization

- **t3.micro instances** for EC2 (Free Tier eligible)
- **db.t3.micro** for RDS (Free Tier eligible)
- **S3 Standard** storage with lifecycle policies
- **Auto Scaling** to scale down during low traffic
- **Load Balancer** only when needed

## 🧪 Testing

### Local Development
1. Start backend server:
```bash
cd backend
npm install
npm run dev
```

2. Update frontend API URL:
```javascript
const API_BASE_URL = 'http://localhost:3000';
```

3. Open `index.html` in browser

### Production Testing
1. Use Load Balancer DNS name
2. Test all user flows
3. Verify file uploads to S3
4. Check email notifications
5. Monitor CloudWatch metrics

## 🔄 CI/CD Pipeline (Optional)

For automated deployments, you can set up:
- **AWS CodePipeline** for CI/CD
- **AWS CodeBuild** for building and testing
- **AWS CodeDeploy** for deployment
- **GitHub Actions** as alternative

## 📝 Troubleshooting

### Common Issues

1. **CORS Errors**: Ensure backend allows frontend origin
2. **Database Connection**: Check security group and VPC settings
3. **S3 Upload Errors**: Verify IAM permissions and bucket policy
4. **Lambda Failures**: Check CloudWatch logs for Lambda function
5. **Load Balancer Health**: Verify target group health checks

### Logs and Monitoring
- **Application Logs**: CloudWatch Logs
- **Access Logs**: Load Balancer access logs
- **Database Logs**: RDS enhanced monitoring
- **S3 Access Logs**: S3 server access logging

## 📞 Support

For issues and questions:
1. Check CloudWatch logs
2. Verify AWS resource configurations
3. Review security group rules
4. Ensure environment variables are correct

---

**Note**: This project demonstrates enterprise-grade AWS architecture with scalability, security, and monitoring best practices.
