#!/bin/bash

# Student Assignment Submission System - Deployment Script
# This script automates the deployment of the entire AWS infrastructure

set -e

# Configuration
ENVIRONMENT="production"
STACK_PREFIX="assignment"
REGION="us-east-1"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Helper functions
log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check prerequisites
check_prerequisites() {
    log_info "Checking prerequisites..."
    
    # Check AWS CLI
    if ! command -v aws &> /dev/null; then
        log_error "AWS CLI is not installed. Please install it first."
        exit 1
    fi
    
    # Check AWS credentials
    if ! aws sts get-caller-identity &> /dev/null; then
        log_error "AWS credentials are not configured. Please run 'aws configure'."
        exit 1
    fi
    
    # Check Node.js
    if ! command -v node &> /dev/null; then
        log_error "Node.js is not installed. Please install Node.js 18+."
        exit 1
    fi
    
    log_info "Prerequisites check passed."
}

# Deploy VPC and networking
deploy_vpc() {
    log_info "Deploying VPC and networking..."
    
    aws cloudformation deploy \
        --template-file aws/vpc/vpc-configuration.yaml \
        --stack-name "${STACK_PREFIX}-vpc" \
        --parameter-overrides Environment=$ENVIRONMENT \
        --capabilities CAPABILITY_IAM \
        --region $REGION
    
    log_info "VPC deployment completed."
}

# Get VPC outputs
get_vpc_outputs() {
    log_info "Getting VPC outputs..."
    
    VPC_ID=$(aws cloudformation describe-stacks \
        --stack-name "${STACK_PREFIX}-vpc" \
        --query 'Stacks[0].Outputs[?OutputKey==`'$ENVIRONMENT'-VPC-ID`].OutputValue' \
        --output text --region $REGION)
    
    PUBLIC_SUBNET_1=$(aws cloudformation describe-stacks \
        --stack-name "${STACK_PREFIX}-vpc" \
        --query 'Stacks[0].Outputs[?OutputKey==`'$ENVIRONMENT'-Public-Subnet-1-ID`].OutputValue' \
        --output text --region $REGION)
    
    PUBLIC_SUBNET_2=$(aws cloudformation describe-stacks \
        --stack-name "${STACK_PREFIX}-vpc" \
        --query 'Stacks[0].Outputs[?OutputKey==`'$ENVIRONMENT'-Public-Subnet-2-ID`].OutputValue' \
        --output text --region $REGION)
    
    EC2_SG_ID=$(aws cloudformation describe-stacks \
        --stack-name "${STACK_PREFIX}-vpc" \
        --query 'Stacks[0].Outputs[?OutputKey==`'$ENVIRONMENT'-EC2-SG-ID`].OutputValue' \
        --output text --region $REGION)
    
    RDS_SG_ID=$(aws cloudformation describe-stacks \
        --stack-name "${STACK_PREFIX}-vpc" \
        --query 'Stacks[0].Outputs[?OutputKey==`'$ENVIRONMENT'-RDS-SG-ID`].OutputValue' \
        --output text --region $REGION)
    
    log_info "VPC outputs retrieved."
}

# Create S3 bucket
create_s3_bucket() {
    log_info "Creating S3 bucket..."
    
    BUCKET_NAME="assignment-submissions-bucket-$(date +%s)"
    
    # Create bucket
    aws s3 mb s3://$BUCKET_NAME --region $REGION
    
    # Enable encryption
    aws s3api put-bucket-encryption \
        --bucket $BUCKET_NAME \
        --server-side-encryption-configuration '{
            "Rules": [
                {
                    "ApplyServerSideEncryptionByDefault": {
                        "SSEAlgorithm": "AES256"
                    }
                }
            ]
        }' --region $REGION
    
    # Block public access
    aws s3api put-public-access-block \
        --bucket $BUCKET_NAME \
        --public-access-block-configuration '{
            "BlockPublicAcls": true,
            "IgnorePublicAcls": true,
            "BlockPublicPolicy": true,
            "RestrictPublicBuckets": true
        }' --region $REGION
    
    log_info "S3 bucket created: $BUCKET_NAME"
}

# Create RDS database
create_rds() {
    log_info "Creating RDS database..."
    
    DB_PASSWORD=$(openssl rand -base64 32)
    DB_IDENTIFIER="${STACK_PREFIX}-db"
    
    aws rds create-db-instance \
        --db-instance-identifier $DB_IDENTIFIER \
        --db-instance-class db.t3.micro \
        --engine mysql \
        --engine-version 8.0.35 \
        --master-username admin \
        --master-user-password $DB_PASSWORD \
        --allocated-storage 20 \
        --storage-type gp2 \
        --storage-encrypted \
        --vpc-security-group-ids $RDS_SG_ID \
        --db-subnet-group-name default \
        --backup-retention-period 7 \
        --multi-az \
        --region $REGION
    
    # Wait for database to be available
    log_info "Waiting for RDS instance to be available..."
    aws rds wait db-instance-available \
        --db-instance-identifier $DB_IDENTIFIER \
        --region $REGION
    
    # Get database endpoint
    DB_HOST=$(aws rds describe-db-instances \
        --db-instance-identifier $DB_IDENTIFIER \
        --query 'DBInstances[0].Endpoint.Address' \
        --output text --region $REGION)
    
    log_info "RDS database created: $DB_HOST"
}

# Create IAM role and instance profile
create_iam_role() {
    log_info "Creating IAM role and instance profile..."
    
    ROLE_NAME="${STACK_PREFIX}-ec2-role"
    PROFILE_NAME="${STACK_PREFIX}-ec2-profile"
    
    # Create role
    aws iam create-role \
        --role-name $ROLE_NAME \
        --assume-role-policy-document file://aws/iam/ec2-instance-role.json \
        --region $REGION
    
    # Attach policies
    aws iam put-role-policy \
        --role-name $ROLE_NAME \
        --policy-name S3RDSAccess \
        --policy-document file://aws/iam/ec2-s3-policy.json \
        --region $REGION
    
    # Create instance profile
    aws iam create-instance-profile \
        --instance-profile-name $PROFILE_NAME \
        --region $REGION
    
    # Wait for role to be created
    sleep 10
    
    # Add role to instance profile
    aws iam add-role-to-instance-profile \
        --instance-profile-name $PROFILE_NAME \
        --role-name $ROLE_NAME \
        --region $REGION
    
    log_info "IAM role and instance profile created."
}

# Deploy Auto Scaling and Load Balancer
deploy_scaling() {
    log_info "Deploying Auto Scaling and Load Balancer..."
    
    aws cloudformation deploy \
        --template-file aws/scaling/load-balancer-auto-scaling.yaml \
        --stack-name "${STACK_PREFIX}-scaling" \
        --parameter-overrides \
            Environment=$ENVIRONMENT \
            VPCId=$VPC_ID \
            PublicSubnet1Id=$PUBLIC_SUBNET_1 \
            PublicSubnet2Id=$PUBLIC_SUBNET_2 \
            EC2SecurityGroupId=$EC2_SG_ID \
        --capabilities CAPABILITY_IAM \
        --region $REGION
    
    log_info "Auto Scaling and Load Balancer deployment completed."
}

# Deploy Lambda function
deploy_lambda() {
    log_info "Deploying Lambda function..."
    
    # Update Lambda template with actual values
    sed -i.tmp "s/!Ref RDSHost/$DB_HOST/g" aws/lambda/upload-notification.yaml
    sed -i.tmp "s/!Ref DBUser/admin/g" aws/lambda/upload-notification.yaml
    sed -i.tmp "s/!Ref DBPassword/$DB_PASSWORD/g" aws/lambda/upload-notification.yaml
    
    aws cloudformation deploy \
        --template-file aws/lambda/upload-notification.yaml \
        --stack-name "${STACK_PREFIX}-lambda" \
        --parameter-overrides Environment=$ENVIRONMENT \
        --capabilities CAPABILITY_IAM \
        --region $REGION
    
    # Restore original file
    mv aws/lambda/upload-notification.yaml.tmp aws/lambda/upload-notification.yaml
    
    log_info "Lambda function deployment completed."
}

# Get Load Balancer DNS
get_lb_dns() {
    log_info "Getting Load Balancer DNS name..."
    
    LB_DNS=$(aws cloudformation describe-stacks \
        --stack-name "${STACK_PREFIX}-scaling" \
        --query 'Stacks[0].Outputs[?OutputKey==`'$ENVIRONMENT'-LoadBalancer-DNS`].OutputValue' \
        --output text --region $REGION)
    
    log_info "Load Balancer DNS: $LB_DNS"
}

# Update frontend configuration
update_frontend_config() {
    log_info "Updating frontend configuration..."
    
    # Update API base URL in JavaScript
    sed -i.tmp "s|localhost:3000|$LB_DNS|g" js/script.js
    
    log_info "Frontend configuration updated."
}

# Create environment file
create_env_file() {
    log_info "Creating environment file..."
    
    cat > backend/.env << EOF
AWS_REGION=$REGION
S3_BUCKET_NAME=$BUCKET_NAME
DB_HOST=$DB_HOST
DB_USER=admin
DB_PASSWORD=$DB_PASSWORD
DB_NAME=assignment_system
JWT_SECRET=$(openssl rand -base64 64)
PORT=3000
NODE_ENV=production
EOF
    
    log_info "Environment file created: backend/.env"
}

# Cleanup function
cleanup() {
    log_info "Cleaning up temporary files..."
    rm -f aws/lambda/upload-notification.yaml.tmp
    rm -f js/script.js.tmp
}

# Main deployment function
main() {
    log_info "Starting deployment of Student Assignment Submission System..."
    
    # Set trap for cleanup
    trap cleanup EXIT
    
    # Run deployment steps
    check_prerequisites
    deploy_vpc
    get_vpc_outputs
    create_s3_bucket
    create_rds
    create_iam_role
    deploy_scaling
    deploy_lambda
    get_lb_dns
    update_frontend_config
    create_env_file
    
    log_info "Deployment completed successfully!"
    log_info "Application is available at: http://$LB_DNS"
    log_info "Database endpoint: $DB_HOST"
    log_info "S3 bucket: $BUCKET_NAME"
    
    log_warn "Please save the following information:"
    log_warn "- Database password: $DB_PASSWORD"
    log_warn "- Load Balancer DNS: $LB_DNS"
    log_warn "- S3 Bucket Name: $BUCKET_NAME"
}

# Run main function
main "$@"
