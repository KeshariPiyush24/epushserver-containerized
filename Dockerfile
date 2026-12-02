FROM tomcat:9.0-jdk8-temurin

# Clean Tomcat's sample apps; the eSSL app lives at /iclock (devices push to /iclock/*).
RUN rm -rf /usr/local/tomcat/webapps/*
COPY app/iclock/ /usr/local/tomcat/webapps/iclock/
# Runtime dirs the app writes to are empty in the source, so git does not keep them.
RUN cd /usr/local/tomcat/webapps/iclock && mkdir -p WEB-INF/DeviceInfo/DeviceErrorInfo WEB-INF/DeviceInfo/Device_Processed img/LogImage img/LogImageBL img/LogTempImage
COPY docker/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

ENV TZ=Asia/Kolkata \
    DB_HOST=db DB_PORT=5432 DB_NAME=epushserver \
    DB_USER=epush DB_PASSWORD=epush \
    JAVA_OPTS="-Xms256m -Xmx1g -XX:+ExitOnOutOfMemoryError"

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
  CMD bash -c 'exec 3<>/dev/tcp/127.0.0.1/8080' || exit 1

ENTRYPOINT ["/entrypoint.sh"]
CMD ["catalina.sh", "run"]
