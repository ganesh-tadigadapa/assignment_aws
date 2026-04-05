# PostgreSQL Setup Guide

## 🗄️ Local PostgreSQL Setup

### Option A: Docker (Recommended)

**Prerequisites:**
- Docker Desktop installed on Windows

**Steps:**
1. **Start PostgreSQL Container:**
   ```bash
   docker-compose up -d
   ```

2. **Verify Connection:**
   ```bash
   docker-compose exec postgres psql -U postgres -d assignment_system -c "SELECT version();"
   ```

3. **Access pgAdmin (Web Interface):**
   - URL: http://localhost:5050
   - Email: admin@assignment.com
   - Password: admin123

4. **Stop Containers:**
   ```bash
   docker-compose down
   ```

### Option B: Native Installation

**Download PostgreSQL:**
1. Visit https://www.postgresql.org/download/windows/
2. Download and install PostgreSQL 15+
3. During installation, set password: `password`
4. Install pgAdmin (included in installer)

**Manual Setup:**
1. Open pgAdmin or psql
2. Create database:
   ```sql
   CREATE DATABASE assignment_system;
   ```

## ☁️ AWS RDS PostgreSQL Setup

### 1. Create RDS Instance

**Using AWS CLI:**
```bash
aws rds create-db-instance \
  --db-instance-identifier assignment-postgres \
  --db-instance-class db.t3.micro \
  --engine postgres \
  --engine-version 15.4 \
  --master-username postgres \
  --master-user-password YourSecurePassword123! \
  --allocated-storage 20 \
  --storage-type gp2 \
  --storage-encrypted \
  --vpc-security-group-ids sg-xxxxxxxxx \
  --db-subnet-group-name default \
  --backup-retention-period 7 \
  --multi-az \
  --region us-east-1
```

**Using AWS Console:**
1. Navigate to RDS → Create database
2. Choose "Standard Create" → "PostgreSQL"
3. Templates: "Free tier"
4. Settings:
   - DB instance identifier: `assignment-postgres`
   - Master username: `postgres`
   - Master password: Create secure password
5. Connectivity:
   - VPC: Choose your VPC
   - Security group: Create new or use existing
6. Create database

### 2. Configure Security

**Security Group Rules:**
- Inbound: PostgreSQL (Port 5432) from your IP/EC2 security group
- Outbound: All traffic

**VPC Configuration:**
- Place RDS in private subnets
- Ensure EC2 instances can reach RDS

### 3. Update Environment Variables

**For Local Development (.env):**
```env
DATABASE_URL="postgresql://postgres:password@localhost:5432/assignment_system"
```

**For AWS Production (.env.production):**
```env
DATABASE_URL="postgresql://postgres:YourSecurePassword123!@assignment-postgres.xxxxxxxxxx.us-east-1.rds.amazonaws.com:5432/assignment_system"
```

### 4. Database Migration

**Generate Prisma Client:**
```bash
npx prisma generate
```

**Run Migrations:**
```bash
npx prisma migrate dev --name init
```

**Push Schema (for development):**
```bash
npx prisma db push
```

## 🔧 Database Management

### Prisma Studio (Database GUI)
```bash
npx prisma studio
```
Opens at: http://localhost:5555

### Common Commands
```bash
# Reset database
npx prisma migrate reset

# View migration status
npx prisma migrate status

# Deploy migrations to production
npx prisma migrate deploy

# Seed database (if you have seed script)
npx prisma db seed
```

## 🔒 Security Best Practices

### Local Development
- Use strong passwords
- Don't commit .env files
- Use Docker networks for isolation

### AWS RDS
- Enable encryption at rest
- Use VPC with private subnets
- Configure security groups properly
- Enable automated backups
- Use Multi-AZ for production
- Monitor with CloudWatch

## 📊 Monitoring

### CloudWatch Metrics
- CPUUtilization
- DatabaseConnections
- FreeableMemory
- ReadIOPS/WriteIOPS
- NetworkReceiveThroughput

### Enhanced Monitoring
- Enable for detailed OS metrics
- Set up CloudWatch alarms
- Create dashboards

## 🔄 Backup & Recovery

### Automated Backups
- Enabled by default (7 days retention)
- Point-in-time recovery (35 days)
- Manual snapshots

### Backup Commands
```bash
# Create manual snapshot
aws rds create-db-snapshot \
  --db-instance-identifier assignment-postgres \
  --db-snapshot-identifier assignment-backup-$(date +%Y%m%d)

# Restore from snapshot
aws rds restore-db-instance-from-db-snapshot \
  --db-instance-identifier assignment-postgres-restored \
  --db-snapshot-identifier assignment-backup-20231201
```

## 🚀 Performance Optimization

### Connection Pooling
- Use PgBouncer for production
- Configure appropriate pool size
- Monitor connection limits

### Indexing
- Prisma creates basic indexes
- Add custom indexes for queries
- Analyze query performance

### Scaling
- Read replicas for read-heavy workloads
- Vertical scaling (increase instance size)
- Horizontal scaling (sharding for large datasets)
