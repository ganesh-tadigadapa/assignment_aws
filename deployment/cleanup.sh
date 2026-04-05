#!/bin/bash

# Student Assignment Submission System - Cleanup Script
# This script removes all AWS resources created during deployment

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

# Confirm cleanup
confirm_cleanup() {
    echo -e "${RED}WARNING: This will delete all AWS resources created for the assignment system.${NC}"
    echo -e "${RED}This action cannot be undone.${NC}"
    echo ""
    read -p "Are you sure you want to continue? (yes/no): " -n 1 -r
    echo ""
    
    if [[ ! $REPLY =~ ^[Yy][Ee][Ss]$ ]]; then
        log_info "Cleanup cancelled."
        exit 0
    fi
}

# Delete CloudFormation stacks
delete_stacks() {
    log_info "Deleting CloudFormation stacks..."
    
    # Delete Lambda stack
    if aws cloudformation describe-stacks --stack-name "${STACK_PREFIX}-lambda" --region $REGION &>/dev/null; then
        log_info "Deleting Lambda stack..."
        aws cloudformation delete-stack --stack-name "${STACK_PREFIX}-lambda" --region $REGION
        aws cloudformation wait stack-delete-complete --stack-name "${STACK_PREFIX}-lambda" --region $REGION
    fi
    
    # Delete Scaling stack
    if aws cloudformation describe-stacks --stack-name "${STACK_PREFIX}-scaling" --region $REGION &>/dev/null; then
        log_info "Deleting Scaling stack..."
        aws cloudformation delete-stack --stack-name "${STACK_PREFIX}-scaling" --region $REGION
        aws cloudformation wait stack-delete-complete --stack-name "${STACK_PREFIX}-scaling" --region $REGION
    fi
    
    # Delete VPC stack
    if aws cloudformation describe-stacks --stack-name "${STACK_PREFIX}-vpc" --region $REGION &>/dev/null; then
        log_info "Deleting VPC stack..."
        aws cloudformation delete-stack --stack-name "${STACK_PREFIX}-vpc" --region $REGION
        aws cloudformation wait stack-delete-complete --stack-name "${STACK_PREFIX}-vpc" --region $REGION
    fi
    
    log_info "CloudFormation stacks deleted."
}

# Delete RDS database
delete_rds() {
    log_info "Deleting RDS database..."
    
    DB_IDENTIFIER="${STACK_PREFIX}-db"
    
    if aws rds describe-db-instances --db-instance-identifier $DB_IDENTIFIER --region $REGION &>/dev/null; then
        # Skip final snapshot for demo purposes (remove --skip-final-snapshot for production)
        aws rds delete-db-instance \
            --db-instance-identifier $DB_IDENTIFIER \
            --skip-final-snapshot \
            --delete-automated-backups \
            --region $REGION
        
        log_info "Waiting for RDS instance to be deleted..."
        aws rds wait db-instance-deleted --db-instance-identifier $DB_IDENTIFIER --region $REGION
    fi
    
    log_info "RDS database deleted."
}

# Delete S3 bucket
delete_s3_bucket() {
    log_info "Deleting S3 bucket..."
    
    # Find bucket with assignment-submissions-bucket prefix
    BUCKETS=$(aws s3api list-buckets --query 'Buckets[?starts_with(Name, `assignment-submissions-bucket`)].Name' --output text --region $REGION)
    
    for bucket in $BUCKETS; do
        log_info "Deleting bucket: $bucket"
        
        # Empty bucket first
        aws s3 rm s3://$bucket --recursive --region $REGION
        
        # Delete bucket
        aws s3 rb s3://$bucket --region $REGION
    done
    
    log_info "S3 buckets deleted."
}

# Delete IAM role and instance profile
delete_iam() {
    log_info "Deleting IAM role and instance profile..."
    
    ROLE_NAME="${STACK_PREFIX}-ec2-role"
    PROFILE_NAME="${STACK_PREFIX}-ec2-profile"
    
    # Remove role from instance profile
    if aws iam get-instance-profile --instance-profile-name $PROFILE_NAME --region $REGION &>/dev/null; then
        aws iam remove-role-from-instance-profile \
            --instance-profile-name $PROFILE_NAME \
            --role-name $ROLE_NAME \
            --region $REGION
        
        # Delete instance profile
        aws iam delete-instance-profile --instance-profile-name $PROFILE_NAME --region $REGION
    fi
    
    # Delete role policies
    if aws iam get-role --role-name $ROLE_NAME --region $REGION &>/dev/null; then
        aws iam delete-role-policy --role-name $ROLE_NAME --policy-name S3RDSAccess --region $REGION
        
        # Delete role
        aws iam delete-role --role-name $ROLE_NAME --region $REGION
    fi
    
    log_info "IAM resources deleted."
}

# Clean up local files
cleanup_local() {
    log_info "Cleaning up local files..."
    
    # Restore original script.js if backup exists
    if [ -f "js/script.js.tmp" ]; then
        mv js/script.js.tmp js/script.js
        log_info "Restored original script.js"
    fi
    
    # Remove environment file
    if [ -f "backend/.env" ]; then
        rm backend/.env
        log_info "Removed environment file"
    fi
    
    log_info "Local cleanup completed."
}

# Main cleanup function
main() {
    log_info "Starting cleanup of Student Assignment Submission System..."
    
    confirm_cleanup
    
    # Run cleanup steps
    delete_stacks
    delete_rds
    delete_s3_bucket
    delete_iam
    cleanup_local
    
    log_info "Cleanup completed successfully!"
    log_info "All AWS resources have been removed."
}

# Run main function
main "$@"
