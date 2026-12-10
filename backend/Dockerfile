FROM eclipse-temurin:25-jdk AS build
WORKDIR /build
COPY gradlew build.gradle settings.gradle ./
COPY gradle ./gradle
COPY src ./src
RUN sh ./gradlew --no-daemon bootJar

FROM eclipse-temurin:25-jre
RUN apt-get update && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 jobslab && useradd --uid 10001 --gid jobslab jobslab \
    && install -d -o jobslab -g jobslab /app/uploads
WORKDIR /app
COPY --from=build /build/build/libs/jobslab-*.jar ./app.jar
# DB 마이그레이션 SQL. 서버의 업데이터(deploy/oci/migrate.sh)가 이미지에서 꺼내 적용한다.
COPY migrations ./migrations
USER jobslab
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
